import PocketBase from 'pocketbase';

let pb: PocketBase | null = null;

export function getPocketBase(): PocketBase {
  if (pb) return pb;

  const url = process.env.NEXT_PUBLIC_POCKETBASE_URL || 'http://localhost:8090';
  pb = new PocketBase(url);
  pb.autoCancellation(false);

  return pb;
}
