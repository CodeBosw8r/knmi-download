class PageController {


    constructor() {
        // this.currentLocation = [52.1583, 4.4874]; // Coordinates for Leiden
        this.currentLocation = [51.5994, 4.7173]; // Coordinates for Prinsenbeek
        this.currentPlaats = 'Prinsenbeek';
        this.currentDataKey = null; // Will be set when the data key is determined
        this.currentIndexData = null; // Will be set when the index data is loaded
        this.currentTileNumber = null; // Will be set when the tile number is determined
        this.currentTileData = null; // Will be set when the tile data is loaded
        this.currentXY = null; // Will be set when the location is found in the area
    }

    initialize() {

        const now = Date.now();
        const dataKeys = [this.getDataKeyFromTime(now), this.getDataKeyFromTime(now - 5 * 60 * 1000)];

        // dataKeys.pop(); // Remove the last element
        // dataKeys.pop();
        // dataKeys.push('202508020600'); // Add a specific data key

        dataKeys.pop(); // Remove the last element
        dataKeys.pop();
        // dataKeys.push('202508051945'); // Add a specific data key
        dataKeys.push('202508160820'); // Add a specific data key

        console.log('datakeys', dataKeys);

        const tryKeys = (dataKeys) => {

            if (dataKeys.length > 0) {

                const dataKey = dataKeys.shift();

                console.log("trying " + dataKey);

                const indexFile = '/data/tiles/' + dataKey + '/index.json';

                // Implement the logic to load the index data from the indexFile
                // Once the data is loaded, call this.onIndexDataLoaded(data);
                fetch(indexFile)
                    .then(response => response.json())
                    .then(data => {
                        this.onDataUpdate(dataKey, data);
                        while (dataKeys.length > 0) {
                            dataKeys.shift(); // Clear remaining keys
                        }
                    })
                    .catch(error => {
                        console.error('Error loading index data:', error);
                        if (dataKeys.length > 0) {
                            console.log("Retrying with next key...");
                            tryKeys(dataKeys); // Try the next key if available
                        }
                    });
            }
        }

        tryKeys(dataKeys);

    }

    getDataKeyFromTime(time) {

        const year = new Date(time).getFullYear();
        const month = String(new Date(time).getUTCMonth() + 1).padStart(2, '0');
        const day = String(new Date(time).getUTCDate()).padStart(2, '0');
        const hours = String(new Date(time).getUTCHours()).padStart(2, '0');

        // round minutes down to last multiple of 5 minutes
        const roundedMinutes = Math.floor(new Date(time).getUTCMinutes() / 5) * 5;
        const minutes = String(roundedMinutes).padStart(2, '0');

        // Construct the data key in the format YYYYMMDDHHMM
        const dataKey = `${year}${month}${day}${hours}${minutes}`;
        return dataKey;

    }

    onDataUpdate(newDataKey, indexData) {
        console.log('Data key changed to:', newDataKey, indexData);

        this.currentDataKey = newDataKey;
        this.currentIndexData = indexData;

        console.log(this.currentLocation);
        const isLocationInArea = this.isInArea(this.currentLocation, indexData.geography.corners);
        console.log('Is current location in area:', isLocationInArea);
        const xy = this.getXY(this.currentLocation, indexData.geography.corners, indexData.geography.columns, indexData.geography.rows);
        console.log('Current location in XY:', xy);

        // find the tile number
        if (xy) {

            this.currentXY = xy;

            const tileNumber = this.getTileNumber(xy[0], xy[1], indexData.geography.columns, indexData.geography.rows, indexData.tileSize);

            this.currentTileNumber = tileNumber;

            const onTileDataLoaded = this.onTileDataLoaded.bind(this);

            // load the tile data
            const tileFile = `/data/tiles/${newDataKey}/tile_${tileNumber}.json`;
            fetch(tileFile)
                .then(response => response.json())
                .then(tileData => onTileDataLoaded(tileData))
                .catch(error => {
                    console.error('Error loading tile data:', error);
                });

            // console.log('Tile number for current location:', tileNumber);
        } else {
            console.log('Current location is not in the area defined by the corners.');
        }

    }

    onTileDataLoaded(tileData) {
        console.log('Tile data loaded:', tileData.length, 'items, indexData:', this.currentIndexData);

        this.currentTileData = tileData;

        const tileSize = this.currentIndexData.tileSize;
        const columns = this.currentIndexData.geography.columns;
        const rows = this.currentIndexData.geography.rows;
        const x = this.currentXY[0];
        const y = this.currentXY[1];
        const numTimes = this.currentIndexData.times.length;

        const tileWidth = Math.min(tileSize, columns - x);
        const tileHeight = Math.min(tileSize, rows - y);

        // determine index within the tile
        const startX = x % tileSize;
        const startY = y % tileSize;

        // Calculate the index in the tile data
        const startIndex = (startY * tileSize * numTimes) + (startX * numTimes);

        const endIndex = startIndex + numTimes;

        const timesData = this.getTileLocationData(startIndex, endIndex, tileData);

        console.log('Tile number:', this.currentTileNumber);
        console.log('Tile size:', tileSize);
        console.log('Columns:', columns, 'Rows:', rows);
        console.log('Tile width:', tileWidth, 'Tile height:', tileHeight);
        console.log('Num data points in tile:', tileWidth * tileHeight * numTimes);
        console.log('Start X:', startX, 'Start Y:', startY);
        console.log('Start index in tile data:', startIndex, 'End index:', endIndex);
        console.log('Times data:', timesData);

    }

    isInArea(latLon, corners) {

        const sw = [corners[0], corners[1]];
        const nw = [corners[2], corners[3]];
        const ne = [corners[4], corners[5]];
        const se = [corners[6], corners[7]];

        const polygon = [sw, nw, ne, se];

        const lat = latLon[0];
        const lon = latLon[1];

        // Check if the point is inside the polygon using the ray-casting algorithm
        let isInside = false;
        for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
            const [xi, yi] = polygon[i];
            const [xj, yj] = polygon[j];
            const intersect = ((yi > lat) !== (yj > lat)) && (lon < (xj - xi) * (lat - yi) / (yj - yi) + xi);
            if (intersect) isInside = !isInside;
        }
        return isInside;

    }

    getXY(latLon, corners, columns, rows) {

        if (this.isInArea(latLon, corners) === false) {
            return null;
        }

        const [lat, lon] = latLon;

        const sw = [corners[1], corners[0]];
        const nw = [corners[3], corners[2]];
        const ne = [corners[5], corners[4]];
        const se = [corners[7], corners[6]];

        // compute east and west on lat
        // west is a point on the line going from sw to nw
        const west = sw[1] + (nw[1] - sw[1]) * (lat - sw[0]) / (nw[0] - sw[0]);

        // east is a point on the line going from se to ne
        const east = se[1] + (ne[1] - se[1]) * (lat - se[0]) / (ne[0] - se[0]);

        const x = Math.floor(lon / (east - west) * columns);
        const y = Math.floor((nw[0] - lat) / (nw[0] - sw[0]) * rows);

        return [x, y];

    }

    getTileNumber(x, y, columns, rows, tileSize) {
        const tilesPerRow = Math.ceil(columns / tileSize);

        const tileNumber = Math.floor(y / tileSize) * tilesPerRow + Math.floor(x / tileSize);

        return tileNumber;
    }

    getTileLocationData(startIndex, endIndex, tileData) {

        const locationData = [];
        const extractedData = [];

        for (let i in tileData) {

            if (typeof tileData[i] === 'object' && tileData[i] !== null && (tileData[i].length == 2)) {

                const value = tileData[i][0];
                const repeat = tileData[i][1];

                if (value !== null && repeat > 0) {
                    for (let j = 0; j < repeat; j++) {
                        extractedData.push(value);
                    }
                }

            } else if (typeof tileData[i] === 'number') {
                extractedData.push(tileData[i]);
            }

        }

        if (startIndex < 0 || endIndex > extractedData.length) {
            console.error('Index out of bounds:', startIndex, endIndex, 'extractedData length:', extractedData.length);
            return null;
        }

        // Extract the data for the specified range
        for (let i = startIndex; i < endIndex; i++) {
            locationData.push(extractedData[i]);
        }

        return locationData;

    }

}