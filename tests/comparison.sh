#!/bin/sh
set -eu
ffmpeg -loglevel error -y -i references/Skoda_14Tr_Side.jpg2.jpg -i screenshots/reference.jpg -filter_complex hstack -q:v 2 screenshots/comparison.jpg
ffmpeg -loglevel error -y -i references/Skoda_14Tr_Side.jpg2.jpg -i screenshots/reference.jpg -filter_complex 'blend=all_mode=average' -q:v 3 screenshots/overlay.jpg
