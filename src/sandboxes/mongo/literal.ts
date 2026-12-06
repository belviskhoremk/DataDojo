/**
 * A small parser for the JavaScript literals used in mongosh: objects with quoted or bare keys
 * (`$gt`, `name`), single or double quoted strings, numbers, booleans, null, arrays, regular
 * expressions (`/^Lo/i`), and the helpers ISODate("..."), new Date("..."), ObjectId("...") (kept as its hex string),
 * NumberInt(n), NumberLong(n), NumberDecimal("..."). Trailing commas and // or /* *\/ comments are allowed.
 */

export class LiteralError extends Error {
  constructor(
    message: string,
    public pos: number,
  ) {
    super(message);
  }
}

export class Reader {
  constructor(
    public src: string,
    public pos = 0,
  ) {}

  error(msg: string): never {
    const line = this.src.slice(0, this.pos).split("\n").length;
    throw new LiteralError(`${msg} (line ${line})`, this.pos);
  }

  ws() {
    for (;;) {
      const c = this.src[this.pos];
      if (c === " " || c === "\t" || c === "\n" || c === "\r") this.pos++;
      else if (this.src.startsWith("//", this.pos)) {
        while (this.pos < this.src.length && this.src[this.pos] !== "\n") this.pos++;
      } else if (this.src.startsWith("/*", this.pos)) {
        const end = this.src.indexOf("*/", this.pos + 2);
        this.pos = end < 0 ? this.src.length : end + 2;
      } else return;
    }
  }

  peek(): string {
    this.ws();
    return this.src[this.pos] ?? "";
  }

  eat(ch: string): boolean {
    if (this.peek() === ch) {
      this.pos++;
      return true;
    }
    return false;
  }

  expect(ch: string) {
    if (!this.eat(ch)) this.error(`Expected "${ch}" but found ${this.peek() ? `"${this.peek()}"` : "the end of the input"}`);
  }

  ident(): string | null {
    this.ws();
    const m = /^[A-Za-z_$][A-Za-z0-9_$]*/.exec(this.src.slice(this.pos));
    if (!m) return null;
    this.pos += m[0].length;
    return m[0];
  }

  string(): string {
    const q = this.src[this.pos];
    this.pos++;
    let out = "";
    while (this.pos < this.src.length && this.src[this.pos] !== q) {
      let c = this.src[this.pos++];
      if (c === "\\") {
        const e = this.src[this.pos++];
        c = e === "n" ? "\n" : e === "t" ? "\t" : e === "u" ? String.fromCharCode(parseInt(this.src.slice(this.pos, (this.pos += 4)), 16)) : e;
      }
      out += c;
    }
    if (this.src[this.pos] !== q) this.error("Unterminated string");
    this.pos++;
    return out;
  }

  value(): unknown {
    const c = this.peek();
    if (c === "{") return this.object();
    if (c === "[") return this.array();
    if (c === '"' || c === "'") return this.string();
    if (c === "/") return this.regex();
    if (/[-+0-9.]/.test(c)) return this.number();
    const save = this.pos;
    const id = this.ident();
    if (id === null) this.error(c ? `Unexpected "${c}"` : "Unexpected end of input");
    switch (id) {
      case "true":
        return true;
      case "false":
        return false;
      case "null":
        return null;
      case "undefined":
        return undefined;
      case "new": {
        const ctor = this.ident();
        if (ctor !== "Date") this.error(`new ${ctor ?? ""} is not supported; use new Date(...)`);
        return this.dateArgs();
      }
      case "ISODate":
      case "Date":
        return this.dateArgs();
      case "ObjectId": {
        this.expect("(");
        // ObjectIds are represented by their hex string: comparisons stay simple and results print cleanly.
        const hex = this.peek() === ")" ? "" : String(this.value());
        this.expect(")");
        return hex;
      }
      case "NumberInt":
      case "NumberLong":
      case "NumberDecimal":
      case "Int32":
      case "Double": {
        this.expect("(");
        const v = Number(this.value());
        this.expect(")");
        return v;
      }
    }
    this.pos = save;
    this.error(`Unknown name "${id}". Values must be literals: numbers, 'strings', true, false, null, {...}, [...]`);
  }

  private dateArgs(): Date {
    this.expect("(");
    if (this.eat(")")) return new Date(0);
    const v = this.value();
    this.expect(")");
    const d = new Date(v as string | number);
    if (Number.isNaN(d.getTime())) this.error(`Invalid date ${JSON.stringify(v)}`);
    return d;
  }

  private number(): number {
    this.ws();
    const m = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?/.exec(this.src.slice(this.pos));
    if (!m) this.error("Invalid number");
    this.pos += m[0].length;
    return Number(m[0]);
  }

  private regex(): RegExp {
    this.pos++;
    let body = "";
    let inClass = false;
    while (this.pos < this.src.length) {
      const c = this.src[this.pos];
      if (c === "\\") {
        body += c + this.src[this.pos + 1];
        this.pos += 2;
        continue;
      }
      if (c === "[") inClass = true;
      if (c === "]") inClass = false;
      if (c === "/" && !inClass) break;
      body += c;
      this.pos++;
    }
    if (this.src[this.pos] !== "/") this.error("Unterminated regular expression");
    this.pos++;
    const flags = /^[gimsuy]*/.exec(this.src.slice(this.pos))![0];
    this.pos += flags.length;
    try {
      return new RegExp(body, flags);
    } catch (e) {
      this.error(`Invalid regular expression: ${(e as Error).message}`);
    }
  }

  private object(): Record<string, unknown> {
    this.expect("{");
    const out: Record<string, unknown> = {};
    while (!this.eat("}")) {
      const c = this.peek();
      let key: string | null;
      if (c === '"' || c === "'") key = this.string();
      else if (/[0-9]/.test(c)) key = String(this.number());
      else key = this.ident();
      if (key === null) this.error(`Expected a field name, found "${c}"`);
      this.expect(":");
      out[key] = this.value();
      if (!this.eat(",")) {
        this.expect("}");
        break;
      }
    }
    return out;
  }

  private array(): unknown[] {
    this.expect("[");
    const out: unknown[] = [];
    while (!this.eat("]")) {
      out.push(this.value());
      if (!this.eat(",")) {
        this.expect("]");
        break;
      }
    }
    return out;
  }
}

export function parseLiteral(src: string): unknown {
  const r = new Reader(src);
  const v = r.value();
  if (r.peek()) r.error(`Unexpected "${r.peek()}" after the value`);
  return v;
}

/** Converts MongoDB extended JSON in fixtures ({"$date": "..."}, {"$oid": "..."}) to live values. */
export function fromExtendedJson(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(fromExtendedJson);
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    const keys = Object.keys(o);
    if (keys.length === 1 && keys[0] === "$date") return new Date(o.$date as string);
    if (keys.length === 1 && keys[0] === "$oid") return String(o.$oid);
    return Object.fromEntries(keys.map((k) => [k, fromExtendedJson(o[k])]));
  }
  return v;
}
