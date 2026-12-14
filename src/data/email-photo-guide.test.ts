import { expect, it } from "vitest";
import { getGuide } from "@/src/data/guides";
import { getGuideRelatedTools } from "@/src/data/guide-related-tools";

it("answers Gmail attachment intent with an official source and a worked example", () => {
  const guide = getGuide("en", "send-large-photos-by-email");
  expect(guide?.title).toMatch(/Gmail.*25 MB/);
  expect(guide?.sources?.some(({ href }) => href.startsWith("https://support.google.com/mail/answer/6584"))).toBe(true);
  const copy = guide?.sections.flatMap(({ paragraphs }) => paragraphs).join(" ") ?? "";
  expect(copy).toMatch(/25 MB of attachments in total/);
  expect(copy).toMatch(/32 MB.*16 MB/);
  expect(copy).not.toMatch(/Gmail and Outlook allow 25 MB/);
  expect(getGuideRelatedTools("en", "send-large-photos-by-email")[0]?.href).toBe("/en/tools/image-compress");
});
