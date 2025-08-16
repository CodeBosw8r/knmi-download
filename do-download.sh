#!/bin/bash

cd /home/erik/workspace/knmi

export KNMI_API_KEY=eyJvcmciOiI1ZTU1NGUxOTI3NGE5NjAwMDEyYTNlYjEiLCJpZCI6ImZlMTU0NDVkYjkzMTQzMjlhNWRjYmFmN2ZlNzYwZDVlIiwiaCI6Im11cm11cjEyOCJ9
export KNMI_DOWNLOAD_DIR=/home/erik/workspace/knmi/data/knmi/
export TILE_DATA_DIR=/home/erik/workspace/knmi/data/tiles/

node download-knmi-files.js
node process-download.js