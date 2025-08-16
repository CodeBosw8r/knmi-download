const fs = require("fs");

// get API key from environment variable
const apiKey = process.env.KNMI_API_KEY;

if (!apiKey) {
    console.error("KNMI_API_KEY not found in environment variables.");
    return;
}

// take download directory from environment variable
const downloadDir = process.env.KNMI_DOWNLOAD_DIR;
if (!downloadDir) {
    console.error("KNMI_DOWNLOAD_DIR not found in environment variables.");
    return;
}

// check if download directory exists
if (!fs.existsSync(downloadDir)) {
    // try to create the directory
    try {
        fs.mkdirSync(downloadDir, { recursive: true });
        console.log(`Download directory created: ${downloadDir}`);
    } catch (error) {
        console.error(`Failed to create download directory: ${downloadDir}`, error);
        return;
    }
}

if (!fs.existsSync(downloadDir)) {
    console.error(`Download directory does not exist: ${downloadDir}`);
    return;
}

// append trailing slash if not present
if (!downloadDir.endsWith("/")) {
    downloadDir += "/";
}

const baseUrl = "https://api.dataplatform.knmi.nl/open-data/v1";
const datasetName = "radar_forecast";
const datasetVersion = "2.0";

// https://api.dataplatform.knmi.nl/open-data/v1/datasets/radar_forecast/versions/2.0/files

const headers = {
    "Authorization": `${apiKey}`
};

const params = {
    "maxKeys": 10,
    "orderBy": "created",
    "sorting": "desc"
};

const checkFiles = (downloadDir, fileData) => {

    // console.log(downloadDir, fileData);
    if (!fileData || !fileData.files || fileData.files.length === 0) {
        console.error("No files found in the response.");
        return;
    }

    fileData.files.forEach(file => {
        const fileName = file.filename;
        const filePath = `${downloadDir}${fileName}`;

        // check if file already exists
        if (fs.existsSync(filePath)) {
            // console.log(`File already exists: ${filePath}`);
            return;
        }

        // retrieve file url
        const accessFileUrl = `${baseUrl}/datasets/${datasetName}/versions/${datasetVersion}/files/${fileName}/url`;
        // console.log(`Fetching file URL for ${fileName}`);

        // fetch file URL
        fetch(accessFileUrl, { headers })
            .then(response => {
                if (!response.ok) {
                    throw new Error(`Failed to fetch file URL for ${fileName}: ${response.statusText}`);
                }
                return response.json();
            })
            .then(data => {
                // console.log(data);
                fileUrl = data.temporaryDownloadUrl;
                // console.log(`File URL for ${fileName} is ${fileUrl}`);

                // download the file
                console.log(`Downloading ${fileName}`);

                fetch(fileUrl)
                    .then(response => {
                        if (!response.ok) {
                            throw new Error(`Failed to download ${fileName}: ${response.statusText}`);
                        }
                        return response.arrayBuffer();
                    })
                    .then(data => {
                        fs.writeFileSync(filePath, Buffer.from(data));
                        console.log(`Downloaded ${fileName}`);

                        // update timestamp
                        const timestamp = file.created || new Date().toISOString();
                        const mtime = new Date(timestamp);
                        fs.utimesSync(filePath, mtime, mtime);
                    })
                    .catch(error => {
                        console.error(`Error downloading file ${fileName}:`, error);
                    });

            })
            .catch(error => {
                console.error(`Error fetching file URL for ${fileName}:`, error);
            });

    });
}

// download file listing from API and check files
const fileListingUrl = `${baseUrl}/datasets/${datasetName}/versions/${datasetVersion}/files?${new URLSearchParams(params).toString()}`;
const fileData = fetch(fileListingUrl, { headers })
    .then(response => { response.json().then(data => checkFiles(downloadDir, data)) })
    .catch(error => {
        console.error("Error fetching file listing:", error);
        return null;
    });
