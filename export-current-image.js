const hdf5 = require("jsfive");
fs = require("fs");
const ab = fs.readFileSync("RAD_NL25_RAC_FM_202507271145.h5");
const f = new hdf5.File(ab.buffer);
const { Jimp } = require("jimp");
// console.log(f.keys)
// import { Jimp } from "jimp";

const imageData = {};

geographic = f.get("geographic");

if (!geographic) {
    console.error("Geographic data not found in the HDF5 file.");
    return;
}

const width = geographic.attrs.geo_number_columns;
const height = geographic.attrs.geo_number_rows;

// console.log(geographic.attrs);
// console.log(geographic.keys);

// overview = f.get("overview");
// console.log(overview.attrs);
// console.log(overview.keys);

// determine number of images
const imageKeys = f.keys.filter(key => key.startsWith("image"));

// convert image keys to numbers and sort them
const imageNumbers = imageKeys.map(key => parseInt(key.replace("image", ""), 10)).sort((a, b) => a - b);

if (imageNumbers.length === 0) {
    console.error("No images found in the HDF5 file.");
    return
}

if (imageNumbers[0] !== 1) {
    console.error("Image numbering does not start from 1. Found images: " + imageNumbers.join(", "));
    return;
}

const image = f.get('image1');

if (image) {

    let jimpImage = new Jimp({ width: width, height: height });

    const imageDataValue = image.get("image_data").value;
    let x = 0;
    let y = 0;

    for (let i = 0; i < imageDataValue.length; i++) {
        // const pixel = image.get("image_data").value.slice(i, i + bytesPerPixel);
        let pixelValue = imageDataValue[i] > 255 ? 255 : imageDataValue[i]; // ensure pixelValue does not exceed 255

        if (x >= width) {
            x = 0;
            y++;
        }

        // Assuming pixelValue is a grayscale value, set it to the Jimp image
        if (pixelValue > 0) {
            const pixelColor = (pixelValue * 0x01010100) + 128; // Convert grayscale to RGB, half-transparent
            jimpImage.setPixelColor(pixelColor, x, y);
        }

        x++;

    }

    // write the image to a file
    jimpImage.write("output_image.png", (err) => {
        if (err) {
            console.error("Error writing image:", err);
        } else {
            console.log("Image written successfully to output_image.png");
        }
    }
    );

}
