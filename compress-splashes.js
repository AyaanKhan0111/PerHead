import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const RES_DIR = path.resolve('android/app/src/main/res');

async function getFiles(dir, fileList = []) {
  const files = await fs.promises.readdir(dir);
  for (const file of files) {
    const filePath = path.join(dir, file);
    const stat = await fs.promises.stat(filePath);
    if (stat.isDirectory()) {
      await getFiles(filePath, fileList);
    } else if (file === 'splash.png') {
      fileList.push(filePath);
    }
  }
  return fileList;
}

async function compressSplashes() {
  try {
    const splashFiles = await getFiles(RES_DIR);
    console.log(`Found ${splashFiles.length} splash.png files to compress.`);

    for (const filePath of splashFiles) {
      const statsBefore = await fs.promises.stat(filePath);
      const originalSizeKB = (statsBefore.size / 1024).toFixed(1);

      const tempPath = filePath + '.temp';
      const image = sharp(filePath);
      const metadata = await image.metadata();

      const maxDim = 1024;
      let resized = false;

      let pipeline = image;
      if (metadata.width > maxDim || metadata.height > maxDim) {
        pipeline = pipeline.resize({
          width: metadata.width >= metadata.height ? maxDim : null,
          height: metadata.height > metadata.width ? maxDim : null,
          fit: 'inside'
        });
        resized = true;
      }

      await pipeline
        .png({ palette: true, compressionLevel: 9, effort: 10 })
        .toFile(tempPath);

      // Overwrite original file
      await fs.promises.rename(tempPath, filePath);

      const statsAfter = await fs.promises.stat(filePath);
      const finalSizeKB = (statsAfter.size / 1024).toFixed(1);

      console.log(`Compressed: ${path.relative(RES_DIR, filePath)}`);
      console.log(`  - Size: ${originalSizeKB} KB -> ${finalSizeKB} KB (${resized ? 'resized to 1024px max' : 'no resize'})`);
    }

    console.log('All splash screens compressed successfully!');
  } catch (error) {
    console.error('Error during compression:', error);
  }
}

compressSplashes();
