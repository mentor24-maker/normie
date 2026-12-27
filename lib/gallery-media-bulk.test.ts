import { describe, expect, it } from "vitest";
import { describeGalleryFiles, splitGalleryBulkFailures } from "@/lib/gallery-media-bulk";

describe("reading a group action's refusals back, one per file", () => {
  it("matches each line to the longest chosen name it starts with", () => {
    expect(
      splitGalleryBulkFailures(["a.png", "a.png: odd.png", "b.png"], ["a.png: odd.png: Storage said no.", "b.png: Gone."])
    ).toEqual([
      { storageName: "a.png: odd.png", message: "Storage said no." },
      { storageName: "b.png", message: "Gone." }
    ]);
  });

  it("keeps a line that names no chosen file, without a name", () => {
    expect(splitGalleryBulkFailures(["a.png"], ["2 of 3 updates failed."])).toEqual([
      { storageName: null, message: "2 of 3 updates failed." }
    ]);
  });

  it("names five files at most", () => {
    expect(describeGalleryFiles(["a", "b"])).toBe('"a", "b"');
    expect(describeGalleryFiles(["a", "b", "c", "d", "e", "f", "g"])).toBe('"a", "b", "c", "d", "e" and 2 more');
  });
});
