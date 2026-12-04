import { describe, expect, it } from "vitest";
import ar from "@/lib/i18n/dictionaries/ar.json";
import en from "@/lib/i18n/dictionaries/en.json";

type Tree = { [key: string]: string | Tree };

function leaves(tree: Tree, prefix = ""): Record<string, string> {
  return Object.entries(tree).reduce<Record<string, string>>((acc, [key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof value === "string" ? { ...acc, [path]: value } : { ...acc, ...leaves(value, path) };
  }, {});
}

describe("dictionaries", () => {
  const arLeaves = leaves(ar);
  const enLeaves = leaves(en);

  it("have exactly the same keys in Arabic and English", () => {
    expect(Object.keys(arLeaves).sort()).toEqual(Object.keys(enLeaves).sort());
  });

  it("have no empty strings", () => {
    for (const [key, value] of Object.entries({ ...arLeaves, ...enLeaves })) {
      expect(value.trim(), key).not.toBe("");
    }
  });

  it("Arabic strings contain Arabic script (catches untranslated copies)", () => {
    const untranslated = Object.entries(arLeaves).filter(
      ([key, value]) => key !== "locale.switchTo" && !/[؀-ۿ]/.test(value),
    );
    expect(untranslated).toEqual([]);
  });
});
