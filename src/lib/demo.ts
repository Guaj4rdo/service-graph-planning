export function isDemoMode(): boolean {
  return process.env.NEXT_PUBLIC_DEMO_MODE === 'true';
}

let idCounter = 0;
export function generateLocalId(): string {
  idCounter++;
  return `local_${Date.now()}_${idCounter}`;
}
