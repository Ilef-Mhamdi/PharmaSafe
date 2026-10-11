import sharp from "sharp";
import fs from "fs";
import path from "path";

const dir = "public/models/clipboard";

for (const file of fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith(".png"))) {
  const p = path.join(dir, file);
  const before = fs.statSync(p).size;
  const out = await sharp(p)
    .resize(1024, 1024, { fit: "inside", withoutEnlargement: true })
    .png({ compressionLevel: 9 })
    .toBuffer();
  fs.writeFileSync(p, out);
  console.log(`${file}: ${(before / 1e6).toFixed(1)} MB -> ${(out.length / 1e6).toFixed(2)} MB`);
}