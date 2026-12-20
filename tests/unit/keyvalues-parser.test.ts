import { describe, expect, it } from "vitest";
import {
  objectEntries,
  parseKeyValues,
  uniqueObject,
} from "@/importers/keyvalues/parser";

describe("KeyValues parser", () => {
  it("handles comments, empty values, escapes, bare values and repeated keys", () => {
    const parsed = parseKeyValues(`
      // line comment
      "root" { "empty" "" bare value "quote" "a\\\"b" /* block */ "same" "1" "same" "2" }
    `);
    const root = uniqueObject(parsed, "root");
    expect(objectEntries(root, "empty")[0].value).toBe("");
    expect(objectEntries(root, "bare")[0].value).toBe("value");
    expect(objectEntries(root, "quote")[0].value).toBe('a"b');
    expect(objectEntries(root, "same")).toHaveLength(2);
  });

  it("keeps literal line breaks, unknown escapes and the next key's line", () => {
    const parsed = parseKeyValues(
      '"名" "首行\n次行\\n下一行 \\t \\r \\"\\\\\\q" // comment\n"名" "重复"',
    );
    expect(parsed.entries).toEqual([
      { key: "名", value: '首行\n次行\n下一行 \t \r "\\\\q', line: 1 },
      { key: "名", value: "重复", line: 3 },
    ]);
    for (const tail of ["no end", "trailing\\", 'escaped\\"', "lines\nhere"])
      expect(() => parseKeyValues('\nkey "' + tail)).toThrow(
        "Unterminated quoted string at line 2",
      );
  });

  it("rejects malformed nesting", () => {
    expect(() => parseKeyValues('"root" { "key" "value"')).toThrow(
      "Missing closing brace",
    );
  });
});
