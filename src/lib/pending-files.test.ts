import { describe, expect, it } from "vitest";
import { setPendingFiles, takePendingFiles } from "./pending-files";

describe("pending tool files", () => {
  const file = () => new File(["%PDF-test"], "merged.pdf", { type: "application/pdf" });

  it("passes the same file only once to the selected tool", () => {
    const original = file();
    setPendingFiles([original], "compress-pdf");
    expect(takePendingFiles("compress-pdf")?.[0]).toBe(original);
    expect(takePendingFiles("compress-pdf")).toBeNull();
  });

  it("drops a directed handoff when a different tool arrives", () => {
    setPendingFiles([file()], "compress-pdf");
    expect(takePendingFiles("split-pdf")).toBeNull();
    expect(takePendingFiles("compress-pdf")).toBeNull();
  });

  it("keeps existing undirected handoffs compatible", () => {
    const original = file();
    setPendingFiles([original]);
    expect(takePendingFiles("compress-pdf")?.[0]).toBe(original);
    setPendingFiles([original]);
    expect(takePendingFiles()?.[0]).toBe(original);
  });
});
