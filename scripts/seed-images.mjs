// LOCAL DEV ONLY: fills the seeded org with placeholder images.
// Run after `supabase db reset`:  node scripts/seed-images.mjs
// Needs SEED_SERVICE_ROLE_KEY (local key from `supabase status -o env`, SERVICE_ROLE_KEY).
// The service key is used only here, never in the app. The script refuses non-local URLs.
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";

const ORG_ID = "11111111-1111-4111-8111-111111111111";
const ITEM_IMAGE_COUNT = 200;
const MEDIA_COUNT = 40;
const UPLOAD_CONCURRENCY = 8;
const BUCKET = "menuloop";

const url = process.env.SEED_SUPABASE_URL ?? "http://127.0.0.1:44321";
const serviceKey = process.env.SEED_SERVICE_ROLE_KEY;

function assertLocal(target) {
  const host = new URL(target).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new Error(`Refusing to seed non-local Supabase host: ${host}`);
  }
}

async function mapInBatches(items, size, fn) {
  for (let i = 0; i < items.length; i += size) {
    await Promise.all(items.slice(i, i + size).map(fn));
  }
}

function placeholderJpeg(index, width, height) {
  const hue = (index * 37) % 360;
  const rgb = hslToRgb(hue / 360, 0.55, 0.6);
  return sharp({ create: { width, height, channels: 3, background: rgb } })
    .jpeg({ quality: 70 })
    .toBuffer();
}

function hslToRgb(h, s, l) {
  const f = (n) => {
    const k = (n + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255);
  };
  return { r: f(0), g: f(8), b: f(4) };
}

async function main() {
  if (!serviceKey) throw new Error("SEED_SERVICE_ROLE_KEY is not set.");
  assertLocal(url);
  const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });

  const { count, error: countError } = await supabase
    .from("org_storage_objects")
    .select("id", { count: "exact", head: true })
    .eq("org_id", ORG_ID);
  if (countError) throw new Error(`Could not read storage rows: ${countError.message}`);
  if (count > 0) {
    console.log("Seed images already exist for this org. Run `supabase db reset` first to redo.");
    return;
  }

  const { data: items, error: itemsError } = await supabase
    .from("items")
    .select("id")
    .eq("org_id", ORG_ID)
    .order("name")
    .limit(ITEM_IMAGE_COUNT);
  if (itemsError) throw new Error(`Could not load items: ${itemsError.message}`);

  const storageRows = [];
  const itemImageRows = [];
  const mediaRows = [];

  const itemFiles = Array.from({ length: items.length }, (_, i) => i);
  await mapInBatches(itemFiles, UPLOAD_CONCURRENCY, async (i) => {
    const body = await placeholderJpeg(i, 400, 300);
    const objectPath = `${ORG_ID}/items/seed-${i}.jpg`;
    await uploadObject(supabase, objectPath, body);
    storageRows.push({ org_id: ORG_ID, kind: "item", object_path: objectPath, byte_size: body.length });
    itemImageRows.push({
      item_id: items[i].id,
      org_id: ORG_ID,
      object_path: objectPath,
      byte_size: body.length,
      revision: 1,
    });
  });

  const mediaFiles = Array.from({ length: MEDIA_COUNT }, (_, i) => i);
  await mapInBatches(mediaFiles, UPLOAD_CONCURRENCY, async (i) => {
    const body = await placeholderJpeg(i + 100, 800, 450);
    const objectPath = `${ORG_ID}/media/seed-${i}.jpg`;
    await uploadObject(supabase, objectPath, body);
    storageRows.push({ org_id: ORG_ID, kind: "media", object_path: objectPath, byte_size: body.length });
    mediaRows.push({
      org_id: ORG_ID,
      name: `Seed image ${i + 1}.jpg`,
      path: objectPath,
      byte_size: body.length,
    });
  });

  await insertRows(supabase, "org_storage_objects", storageRows);
  await insertRows(supabase, "item_images", itemImageRows);
  await insertRows(supabase, "media_assets", mediaRows);

  console.log(
    `Done: ${itemImageRows.length} item photos, ${mediaRows.length} media files, ${storageRows.length} tracked objects.`,
  );
}

async function uploadObject(supabase, objectPath, body) {
  const { error } = await supabase.storage.from(BUCKET).upload(objectPath, body, {
    contentType: "image/jpeg",
    cacheControl: "31536000",
    upsert: true,
  });
  if (error) throw new Error(`Upload failed for ${objectPath}: ${error.message}`);
}

async function insertRows(supabase, table, rows) {
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await supabase.from(table).insert(rows.slice(i, i + 200));
    if (error) throw new Error(`Insert into ${table} failed: ${error.message}`);
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
