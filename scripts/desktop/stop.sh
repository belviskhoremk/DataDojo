#!/usr/bin/env bash
# Stops the local DataDojo server started by launch.sh.
pkill -f "vite preview --port ${DOJO_PORT:-4173}" && echo "Stopped." || echo "Not running."
