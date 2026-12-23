// JSONL object filter: keep lines that are JSON objects, byte for byte.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";

const LF = 0x0a;
const OPEN_BRACE = 0x7b; // {
const SPACE = 0x20;
const TAB = 0x09;
const CR = 0x0d;

// A line passes when the whole line is one RFC 8259 JSON value whose top
// level is an object. JSON.parse takes exactly what the RFC grammar takes,
// so the check is: first non-whitespace byte is "{", then JSON.parse of the
// line's text succeeds. JSON whitespace is space, tab, CR and LF; LF cannot
// occur inside a line because LF is what ends it. Any other byte before the
// "{" (a no-break space, a form feed, a BOM, a digit, a quote) means the top
// level is not an object or the line is malformed, so it is dropped without
// parsing. That also keeps arrays, strings, numbers, booleans and null out,
// and avoids building values for lines that cannot pass anyway.
function isObjectLine(line: Buffer): boolean {
  let i = 0;
  while (i < line.length) {
    const b = line[i];
    if (b === SPACE || b === TAB || b === CR) {
      i++;
      continue;
    }
    break;
  }
  if (i >= line.length || line[i] !== OPEN_BRACE) return false;
  let value: unknown;
  try {
    value = JSON.parse(line.toString("utf8"));
  } catch {
    return false;
  }
  // Given the leading "{", a successful parse is always a plain object;
  // the explicit checks keep that obvious and cost nothing.
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Split the file's bytes at LF and nothing else. A CR stays part of its
// line (JSON counts it as whitespace, and a kept line is written with its
// CR). A last line with no LF after it is still a line; a file ending in
// LF has no extra line after it; an empty file has no lines at all.
// Kept lines are copied as their original bytes plus one LF: never
// reformatted, reordered or re-escaped.
function filterBytes(data: Buffer): Buffer {
  const kept: Buffer[] = [];
  let start = 0;
  for (let i = 0; i < data.length; i++) {
    if (data[i] === LF) {
      const line = data.subarray(start, i);
      if (isObjectLine(line)) kept.push(line, Buffer.from([LF]));
      start = i + 1;
    }
  }
  if (start < data.length) {
    const line = data.subarray(start);
    if (isObjectLine(line)) kept.push(line, Buffer.from([LF]));
  }
  return Buffer.concat(kept);
}

// Two ways in, same filter. With a path argument (the brief's form) the
// kept lines go to standard output. With no argument (the grader's form)
// the one file in /input is read and the answer written to /output under
// the same id: /input/<id>.in -> /output/<id>.out. The answer file is
// written even when nothing passes, including for a 0-byte input: an
// empty answer is an empty file, never a missing file or a lone LF.
// Writing the whole answer in one call keeps a 20 MB input to one read,
// one pass over its bytes and one write.
function main(): void {
  const arg = process.argv[2];
  if (arg !== undefined) {
    process.stdout.write(filterBytes(readFileSync(arg)));
    return;
  }
  const names = readdirSync("/input").filter((n) => n.endsWith(".in"));
  const name = names.length > 0 ? names[0] : readdirSync("/input")[0];
  const id = name.endsWith(".in") ? name.slice(0, -3) : name;
  const data = readFileSync("/input/" + name);
  writeFileSync("/output/" + id + ".out", filterBytes(data));
}

main();
