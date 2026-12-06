/**
 * Relational algebra parser. Accepts Unicode symbols and an ASCII syntax:
 *
 *   σ[cond](R)        select[cond](R)
 *   π[a, b](R)        project[a, b](R)
 *   ρ[S](R)  ρ[S(x, y)](R)  ρ[a -> x](R)      rename[...](R)
 *   R ∪ S   R union S        R ∩ S   R intersect S      R − S   R minus S   R - S
 *   R × S   R cross S        R ⋈ S   R join S  (natural)  R ⋈[cond] S   R join[cond] S (theta)
 *   R ⟕ S   R ljoin S        R ⟖ S   R rjoin S          R ⟗ S   R fjoin S  (outer joins, natural or [cond])
 *   R ÷ S   R div S
 *   T := expr;  (or T ← expr;) assignments, the last expression is the result
 *
 * Conditions: comparisons (= <> != ≠ < <= ≤ > >= ≥) between attributes, numbers and 'strings',
 * combined with and/or/not (∧ ∨ ¬) and parentheses. Arithmetic (+ - * /) is allowed in operands.
 * Binary operators are left associative with equal precedence: use parentheses to group.
 */

export type Cond =
  | { kind: "cmp"; op: string; left: Operand; right: Operand }
  | { kind: "and" | "or"; left: Cond; right: Cond }
  | { kind: "not"; arg: Cond }
  | { kind: "const"; value: boolean };

export type Operand =
  | { kind: "attr"; name: string; qual?: string }
  | { kind: "lit"; value: number | string | null }
  | { kind: "arith"; op: string; left: Operand; right: Operand };

export type RenameSpec = { relation?: string; attrs?: string[]; pairs?: [string, string][] };

export type Expr =
  | { kind: "rel"; name: string }
  | { kind: "select"; cond: Cond; arg: Expr }
  | { kind: "project"; attrs: { name: string; qual?: string }[]; arg: Expr }
  | { kind: "rename"; spec: RenameSpec; arg: Expr }
  | { kind: "union" | "intersect" | "minus" | "cross" | "div"; left: Expr; right: Expr }
  | { kind: "join" | "ljoin" | "rjoin" | "fjoin"; cond?: Cond; left: Expr; right: Expr };

export interface Program {
  assignments: { name: string; expr: Expr }[];
  result: Expr;
}

export class RelAlgError extends Error {
  constructor(
    message: string,
    public pos?: number,
  ) {
    super(message);
  }
}

type Tok = { t: string; v: string; pos: number };

const SYMBOLS: Record<string, string> = {
  "σ": "select",
  "π": "project",
  "ρ": "rename",
  "∪": "union",
  "∩": "intersect",
  "−": "minus",
  "×": "cross",
  "⋈": "join",
  "⟕": "ljoin",
  "⟖": "rjoin",
  "⟗": "fjoin",
  "÷": "div",
  "∧": "and",
  "∨": "or",
  "¬": "not",
  "≠": "<>",
  "≤": "<=",
  "≥": ">=",
  "←": ":=",
};

const WORDS: Record<string, string> = {
  select: "select",
  sigma: "select",
  project: "project",
  pi: "project",
  rename: "rename",
  rho: "rename",
  union: "union",
  intersect: "intersect",
  intersection: "intersect",
  minus: "minus",
  except: "minus",
  difference: "minus",
  cross: "cross",
  times: "cross",
  product: "cross",
  join: "join",
  natjoin: "join",
  ljoin: "ljoin",
  leftjoin: "ljoin",
  rjoin: "rjoin",
  rightjoin: "rjoin",
  fjoin: "fjoin",
  fulljoin: "fjoin",
  outerjoin: "fjoin",
  div: "div",
  divide: "div",
  and: "and",
  or: "or",
  not: "not",
  true: "true",
  false: "false",
  null: "null",
};

export function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (c === "-" && src[i + 1] === "-") {
      while (i < src.length && src[i] !== "\n") i++;
      continue;
    }
    if (SYMBOLS[c]) {
      const v = SYMBOLS[c];
      out.push({ t: ["<>", "<=", ">="].includes(v) ? "cmp" : v === ":=" ? ":=" : "op", v, pos: i });
      i++;
      continue;
    }
    if (c === "_" && src[i + 1] === "{") {
      // σ_{cond}: treat _{ ... } as [ ... ]
      out.push({ t: "[", v: "[", pos: i });
      i += 2;
      let depth = 1;
      const start = i;
      while (i < src.length && depth) {
        if (src[i] === "{") depth++;
        if (src[i] === "}") depth--;
        if (depth) i++;
      }
      out.push(...tokenize(src.slice(start, i)).map((t) => ({ ...t, pos: t.pos + start })));
      out.push({ t: "]", v: "]", pos: i });
      i++;
      continue;
    }
    if (c === "'" || c === '"') {
      let j = i + 1;
      let s = "";
      while (j < src.length && src[j] !== c) s += src[j++];
      if (j >= src.length) throw new RelAlgError("Unclosed string.", i);
      out.push({ t: "str", v: s, pos: i });
      i = j + 1;
      continue;
    }
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[i + 1] ?? ""))) {
      let j = i;
      while (j < src.length && /[0-9.]/.test(src[j])) j++;
      out.push({ t: "num", v: src.slice(i, j), pos: i });
      i = j;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      let j = i;
      while (j < src.length && /[A-Za-z0-9_.]/.test(src[j])) j++;
      const w = src.slice(i, j);
      const kw = WORDS[w.toLowerCase()];
      if (kw && ["true", "false", "null"].includes(kw)) out.push({ t: kw, v: kw, pos: i });
      else if (kw) out.push({ t: "op", v: kw, pos: i });
      else out.push({ t: "id", v: w, pos: i });
      i = j;
      continue;
    }
    const two = src.slice(i, i + 2);
    if ([":=", "<-", "->", "<>", "!=", "<=", ">="].includes(two)) {
      if (two === ":=" || two === "<-") out.push({ t: ":=", v: ":=", pos: i });
      else if (two === "->") out.push({ t: "->", v: "->", pos: i });
      else out.push({ t: "cmp", v: two === "!=" ? "<>" : two, pos: i });
      i += 2;
      continue;
    }
    if ("=<>".includes(c)) {
      out.push({ t: "cmp", v: c, pos: i });
      i++;
      continue;
    }
    if (c === "-") {
      out.push({ t: "minus", v: "-", pos: i });
      i++;
      continue;
    }
    if ("()[],;+*/".includes(c)) {
      out.push({ t: c, v: c, pos: i });
      i++;
      continue;
    }
    throw new RelAlgError(`Unexpected character "${c}".`, i);
  }
  return out;
}

const BINARY = new Set(["union", "intersect", "minus", "cross", "join", "ljoin", "rjoin", "fjoin", "div"]);

class Parser {
  i = 0;
  constructor(private toks: Tok[]) {}
  peek(o = 0): Tok | undefined {
    return this.toks[this.i + o];
  }
  next(): Tok {
    const t = this.toks[this.i++];
    if (!t) throw new RelAlgError("Unexpected end of expression.");
    return t;
  }
  expect(t: string, what = t): Tok {
    const tok = this.peek();
    if (!tok || tok.t !== t) throw new RelAlgError(`Expected ${what}${tok ? ` but found "${tok.v}"` : " at the end"}.`, tok?.pos);
    return this.next();
  }

  program(): Program {
    const assignments: Program["assignments"] = [];
    let result: Expr | null = null;
    while (this.peek()) {
      if (this.peek()?.t === "id" && this.peek(1)?.t === ":=") {
        const name = this.next().v;
        this.next();
        assignments.push({ name, expr: this.expr() });
      } else {
        result = this.expr();
      }
      if (this.peek()?.t === ";") this.next();
      else if (this.peek()) throw new RelAlgError(`Unexpected "${this.peek()!.v}". Separate statements with ";".`, this.peek()!.pos);
    }
    if (!result) {
      if (!assignments.length) throw new RelAlgError("Empty expression.");
      result = { kind: "rel", name: assignments[assignments.length - 1].name };
    }
    return { assignments, result };
  }

  expr(): Expr {
    let left = this.unary();
    for (;;) {
      const t = this.peek();
      if (!t) break;
      const op = t.t === "minus" ? "minus" : t.t === "op" && BINARY.has(t.v) ? t.v : null;
      if (!op) break;
      this.next();
      let cond: Cond | undefined;
      if (this.peek()?.t === "[") {
        if (!["join", "ljoin", "rjoin", "fjoin"].includes(op)) throw new RelAlgError(`Only joins take a condition, not ${op}.`, this.peek()!.pos);
        this.next();
        cond = this.cond();
        this.expect("]");
      }
      const right = this.unary();
      left = ["join", "ljoin", "rjoin", "fjoin"].includes(op)
        ? { kind: op as "join", cond, left, right }
        : { kind: op as "union", left, right };
    }
    return left;
  }

  unary(): Expr {
    const t = this.peek();
    if (!t) throw new RelAlgError("Expected a relation or an operator.");
    if (t.t === "(") {
      this.next();
      const e = this.expr();
      this.expect(")");
      return e;
    }
    if (t.t === "id") {
      this.next();
      return { kind: "rel", name: t.v };
    }
    if (t.t === "op" && (t.v === "select" || t.v === "project" || t.v === "rename")) {
      this.next();
      this.expect("[", `"[" after ${t.v}`);
      if (t.v === "select") {
        const cond = this.cond();
        this.expect("]");
        return { kind: "select", cond, arg: this.unary() };
      }
      if (t.v === "project") {
        const attrs: { name: string; qual?: string }[] = [];
        do {
          if (this.peek()?.t === ",") this.next();
          const id = this.expect("id", "an attribute name").v;
          attrs.push(splitQual(id));
        } while (this.peek()?.t === ",");
        this.expect("]");
        return { kind: "project", attrs, arg: this.unary() };
      }
      const spec = this.renameSpec();
      this.expect("]");
      return { kind: "rename", spec, arg: this.unary() };
    }
    throw new RelAlgError(`Unexpected "${t.v}".`, t.pos);
  }

  renameSpec(): RenameSpec {
    // ρ[S], ρ[S(a,b)], ρ[a -> x, b -> y], ρ[x <- a]
    const first = this.expect("id", "a name").v;
    if (this.peek()?.t === "->" || this.peek()?.t === ":=") {
      const pairs: [string, string][] = [];
      let a = first;
      for (;;) {
        const arrow = this.next();
        const b = this.expect("id", "a name").v;
        pairs.push(arrow.t === "->" ? [a, b] : [b, a]);
        if (this.peek()?.t !== ",") break;
        this.next();
        a = this.expect("id", "a name").v;
      }
      return { pairs };
    }
    if (this.peek()?.t === "(") {
      this.next();
      const attrs: string[] = [];
      do {
        if (this.peek()?.t === ",") this.next();
        attrs.push(this.expect("id", "an attribute name").v);
      } while (this.peek()?.t === ",");
      this.expect(")");
      return { relation: first, attrs };
    }
    return { relation: first };
  }

  cond(): Cond {
    let left = this.condAnd();
    while (this.peek()?.t === "op" && this.peek()!.v === "or") {
      this.next();
      left = { kind: "or", left, right: this.condAnd() };
    }
    return left;
  }
  condAnd(): Cond {
    let left = this.condNot();
    while ((this.peek()?.t === "op" && this.peek()!.v === "and") || this.peek()?.t === ",") {
      this.next();
      left = { kind: "and", left, right: this.condNot() };
    }
    return left;
  }
  condNot(): Cond {
    if (this.peek()?.t === "op" && this.peek()!.v === "not") {
      this.next();
      return { kind: "not", arg: this.condNot() };
    }
    if (this.peek()?.t === "true" || this.peek()?.t === "false") return { kind: "const", value: this.next().t === "true" };
    // A parenthesis may open a condition or an arithmetic operand: try the condition first.
    if (this.peek()?.t === "(") {
      const save = this.i;
      try {
        this.next();
        const c = this.cond();
        this.expect(")");
        if (this.peek()?.t !== "cmp") return c;
      } catch {
        /* fall through to a comparison */
      }
      this.i = save;
    }
    const left = this.operand();
    const op = this.expect("cmp", "a comparison (=, <>, <, <=, >, >=)").v;
    const right = this.operand();
    return { kind: "cmp", op, left, right };
  }
  operand(): Operand {
    let left = this.term();
    while (this.peek()?.t === "+" || this.peek()?.t === "minus") {
      const op = this.next().v;
      left = { kind: "arith", op, left, right: this.term() };
    }
    return left;
  }
  term(): Operand {
    let left = this.atom();
    while (this.peek()?.t === "*" || this.peek()?.t === "/") {
      const op = this.next().v;
      left = { kind: "arith", op, left, right: this.atom() };
    }
    return left;
  }
  atom(): Operand {
    const t = this.next();
    if (t.t === "num") return { kind: "lit", value: Number(t.v) };
    if (t.t === "str") return { kind: "lit", value: t.v };
    if (t.t === "null") return { kind: "lit", value: null };
    if (t.t === "minus") {
      const a = this.atom();
      return { kind: "arith", op: "-", left: { kind: "lit", value: 0 }, right: a };
    }
    if (t.t === "id") return { kind: "attr", ...splitQual(t.v) };
    if (t.t === "(") {
      const o = this.operand();
      this.expect(")");
      return o;
    }
    throw new RelAlgError(`Expected an attribute or a value, found "${t.v}".`, t.pos);
  }
}

export function splitQual(id: string): { name: string; qual?: string } {
  const k = id.lastIndexOf(".");
  return k > 0 ? { qual: id.slice(0, k), name: id.slice(k + 1) } : { name: id };
}

export function parse(src: string): Program {
  return new Parser(tokenize(src)).program();
}
