// Browser-memory-only handoff across soft navigation. A hard reload clears it.
let pending: { files: File[]; targetTool?: string } | null = null;

export function setPendingFiles(files: File[], targetTool?: string): void {
  pending = { files, targetTool };
}

export function takePendingFiles(tool?: string): File[] | null {
  const handoff = pending;
  pending = null;
  if (!handoff || (handoff.targetTool && handoff.targetTool !== tool)) return null;
  return handoff.files;
}
