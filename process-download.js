const hdf5 = require("jsfive");
fs = require("fs");

// take KNMI_DOWNLOAD_DIR from environment variable or default to current directory
const knmiDownloadDir = process.env.KNMI_DOWNLOAD_DIR || "./data/knmi";
if (!fs.existsSync(knmiDownloadDir)) {
    console.error(`Directory ${knmiDownloadDir} does not exist.`);
    process.exit(1);
}

// append a trailing slash if not present
if (!knmiDownloadDir.endsWith("/")) {
    knmiDownloadDir += "/";
}

// take TILE_DATA_DIR from environment variable or default to current directory
let tileDataDir = process.env.TILE_DATA_DIR || "./data/tiles";
if (!fs.existsSync(tileDataDir)) {
    console.error(`Directory ${tileDataDir} does not exist.`);
    process.exit(1);
}

// append a trailing slash if not present
if (!tileDataDir.endsWith("/")) {
    tileDataDir += "/";
}

// find files in the KNMI_DOWNLOAD_DIR that match the pattern RAD_NL25_RAC_FM_YYYYMMDDHHMM.h5
const files = fs.readdirSync(knmiDownloadDir).filter(file => {
    return file.startsWith("RAD_NL25_RAC_FM_") && file.endsWith(".h5");
});

if (files.length === 0) {
    console.error(`No .h5 files found in ${knmiDownloadDir}`);
    process.exit(1);
}

// sort files by date (YYYYMMDDHHMM)
files.sort((a, b) => {
    const dateA = a.match(/RAD_NL25_RAC_FM_(\d{12})/)[1];
    const dateB = b.match(/RAD_NL25_RAC_FM_(\d{12})/)[1];
    return dateA.localeCompare(dateB);
});

// collect two before-last files
const previousFileNames = [];

if (files.length >= 3) {
    previousFileNames.push(files[files.length - 3]);
} else {
    previousFileNames.push(null);
}

if (files.length >= 2) {
    previousFileNames.push(files[files.length - 2]);
} else {
    previousFileNames.push(null);
}

const latestFileName = files[files.length - 1];
// extract YYYYMMDDHHMM from the file name
const latestFileKey = latestFileName.slice(16, 28);

// const latestFileKey = '202508020600'; // hardcoded for testing
// const latestFileName = `RAD_NL25_RAC_FM_${latestFileKey}.h5`;

// console.log(`Latest file: ${latestFileName} (${latestFileKey})`);
// return;

// check if the latest file is already processed
const latestTileDataFile = `${tileDataDir}${latestFileKey}/index.json`;
if (fs.existsSync(latestTileDataFile)) {
    console.log(`Latest file ${latestFileName} is already processed. Skipping...`);
    process.exit(0);
}

const tileDir = `${tileDataDir}${latestFileKey}`;
if (!fs.existsSync(tileDir)) {
    fs.mkdirSync(tileDir, { recursive: false });

    if (!fs.existsSync(tileDir)) {
        console.error(`Failed to create directory ${tileDir}`);
        process.exit(1);
    }
}

const latestFileArrayBuffer = fs.readFileSync(`${knmiDownloadDir}/${files[files.length - 1]}`).buffer;
const latestFile = new hdf5.File(latestFileArrayBuffer);

const indexData = {};

geographic = latestFile.get("geographic");

indexData.geography = {};
indexData.geography.columns = geographic.attrs.geo_number_columns[0];
indexData.geography.rows = geographic.attrs.geo_number_rows[0];
// indexData.geography.pixelSizeX = geographic.attrs.geo_pixel_size_x;
// indexData.geography.pixelSizeY = geographic.attrs.geo_pixel_size_y;
// indexData.geography.columnOffset = geographic.attrs.geo_column_offset;
// indexData.geography.rowOffset = geographic.attrs.geo_row_offset;
indexData.geography.corners = geographic.attrs.geo_product_corners;

// console.log(geographic.attrs);
// console.log(geographic.keys);

// overview = latestFile.get("overview");
// console.log(overview.attrs);
// console.log(overview.keys);

// determine number of images
const imageKeys = latestFile.keys.filter(key => key.startsWith("image"));
// console.log(`Found image keys: ${imageKeys.join(", ")}`);

// convert image keys to numbers and sort them
const imageNumbers = imageKeys.map(key => parseInt(key.replace("image", ""), 10)).sort((a, b) => a - b);

// console.log(`Found ${imageNumbers.length} images: ${imageNumbers.join(", ")}`);

const parseDateTime = (dateTimeString) => {

    // console.log(`Parsing date time string: ${dateTimeString}`);
    // replace semicolon with space and remove milliseconds
    const datePart = dateTimeString.split(";")[0];
    const timePart = dateTimeString.split(";")[1];

    // replace month names with numbers
    const monthNames = {
        "jan": "01", "feb": "02", "mrt": "03", "apr": "04",
        "mei": "05", "jun": "06", "jul": "07", "aug": "08",
        "sep": "09", "okt": "10", "nov": "11", "dec": "12"
    };
    const parts = datePart.split("-");
    if (parts.length !== 3) {
        console.error(`Invalid date part: ${datePart}`);
        return null;
    }
    const day = parts[0].padStart(2, '0');
    const month = monthNames[parts[1].toLowerCase()];
    const year = parts[2];
    if (!month) {
        console.error(`Invalid month name: ${parts[1]}`);
        return null;
    }

    const hours = parseInt(timePart.split(":")[0]);
    const minutes = parseInt(timePart.split(":")[1]);
    const seconds = parseInt(timePart.split(":")[2].replace(".000", ""));

    // console.log(year, month - 1, day, hours, minutes, seconds);
    const parsedDate = new Date(Date.UTC(year, month - 1, day, hours, minutes, seconds));
    // console.log(`Parsed date: ${parsedDate}`);
    return parsedDate;

};

const getLocalTime = (dateTime) => {
    const localDateTime = dateTime.toLocaleString("nl-NL", { timeZone: "Europe/Amsterdam" });
    const hours = localDateTime.split(" ")[1].split(":")[0];
    const minutes = localDateTime.split(" ")[1].split(":")[1];
    const localTime = `${hours}:${minutes}`;
    return localTime;
};

// collect pixel data for each image
const pixelDataPerImage = [];
const timePerImage = [];

// process first image from two previous files if they exist
for (let i = 0; i < 2; i++) {

    let previousFileName = null;

    let previousImageDataValue = null;
    let previousTime = null;

    if (typeof previousFileNames[i] !== 'undefined') {
        previousFileName = previousFileNames[i];
        console.log(`Processing previous file: ${previousFileName}`);
    }

    if (previousFileName) {
        const previousFileArrayBuffer = fs.readFileSync(`${knmiDownloadDir}/${previousFileName}`).buffer;
        const previousFile = new hdf5.File(previousFileArrayBuffer);
        const previousImageKey = `image1`;
        const previousImage = previousFile.get(previousImageKey);

        if (previousImage) {
            previousImageDataValue = previousImage.get("image_data").value;

            let imageDateTimeValid = previousImage.attrs['image_datetime_valid'];
            if (imageDateTimeValid) {
                const dateTime = parseDateTime(imageDateTimeValid);
                previousTime = getLocalTime(dateTime);
            }

            console.log(`Processed image1 from ${previousFileName}`);
        } else {
            console.warn(`No image1 found in ${previousFileName}`);
        }
    } else {
        console.warn(`No previous file available for index ${i}`);
    }

    pixelDataPerImage.push(previousImageDataValue);
    timePerImage.push(previousTime);

}

// process current images
imageNumbers.forEach(imageNumber => {

    console.log(`Processing image${imageNumber}...`);

    const imageKey = `image${imageNumber}`;
    const image = latestFile.get(imageKey);

    if (image) {
        const imageDataValue = image.get("image_data").value;
        pixelDataPerImage.push(imageDataValue);

        let imageTime = null;

        let imageDateTimeValid = image.attrs['image_datetime_valid'];
        if (imageDateTimeValid) {
            const dateTime = parseDateTime(imageDateTimeValid);
            imageTime = getLocalTime(dateTime);
        }

        timePerImage.push(imageTime);

    }
});

console.log(`Collected pixel data for ${pixelDataPerImage.length} images.`);

const tileSize = 25;
const numTileColumns = Math.ceil(indexData.geography.columns / tileSize);
const numTileRows = Math.ceil(indexData.geography.rows / tileSize);
let numTiles = 0;

for (var tileY = 0; tileY < numTileRows; tileY++) {
    for (var tileX = 0; tileX < numTileColumns; tileX++) {
        const tileNumber = tileY * numTileColumns + tileX;
        const tileWidth = Math.min(tileSize, indexData.geography.columns - tileX * tileSize);
        const tileHeight = Math.min(tileSize, indexData.geography.rows - tileY * tileSize);
        console.log(`Processing tile ${tileNumber} at (${tileX}, ${tileY}); size: ${tileWidth}x${tileHeight}`);
        const tileData = [];
        let previousPixelValue = null;
        let lastPixelData = null;

        for (let x = 0; x < tileWidth; x++) {
            for (let y = 0; y < tileHeight; y++) {
                const globalX = tileX * tileSize + x;
                const globalY = tileY * tileSize + y;
                if (globalX < indexData.geography.columns && globalY < indexData.geography.rows) {
                    const index = globalY * indexData.geography.columns + globalX;

                    for (let i = 0; i < pixelDataPerImage.length; i++) {

                        let pixelValue = 0;

                        if (typeof (pixelDataPerImage[i][index]) !== 'undefined') {
                            pixelValue = pixelDataPerImage[i][index];
                        }

                        if (pixelValue === previousPixelValue) {

                            if (typeof (lastPixelData) === 'number') {

                                // replace the last pixel data with an array, set counter to 2
                                lastPixelData = [pixelValue, 2];
                                tileData.pop(); // remove the last entry
                                tileData.push(lastPixelData);

                            } else {

                                // if lastPixelData is an array, increment the last entry
                                lastPixelData[1] += 1;

                            }

                        } else {
                            // If it's a different pixel value, start a new entry
                            tileData.push(pixelValue);
                            lastPixelData = pixelValue;
                        }

                        previousPixelValue = pixelValue;

                    }

                }
            }
        }
        // indexData.images.push({
        //     tileNumber: tileNumber,
        //     tileX: tileX,
        //     tileY: tileY,
        //     tileWidth: tileWidth,
        //     tileHeight: tileHeight
        // });

        // write tile data to file
        const tileFileName = `${tileDir}/tile_${tileNumber}.json`;
        try {
            fs.writeFileSync(tileFileName, JSON.stringify(tileData));
            console.log(`Wrote tile data to ${tileFileName}`);
        } catch (error) {
            console.error(`Failed to write tile data to ${tileFileName}:`, error);
        }

        numTiles++;
    }
}

console.log(`Processed ${numTiles} tiles.`);

// indexData.numTiles = numTiles;
indexData.tileSize = tileSize;
indexData.times = timePerImage;

// write image data to file
try {
    fs.writeFileSync(latestTileDataFile, JSON.stringify(indexData));
    console.log(`Wrote image data to ${latestTileDataFile}`);
} catch (error) {
    console.error(`Failed to write image data to ${latestTileDataFile}:`, error);
}
