# HdTap Public Domain Comics (Paperback 0.8)

A Paperback 0.8 source that searches the Internet Archive for comic items whose metadata explicitly identifies the license as **Public Domain Mark 1.0** or **CC0 1.0**.

## What it does
- Searches Internet Archive titles.
- Only displays results whose `licenseurl` is an exact approved Public Domain Mark or CC0 URL.
- Opens an item as one complete-comic chapter.
- Loads individual JPG, JPEG, PNG, and GIF page files in numeric filename order.

## Current limitations
- This source does not access PornComics.cloud or scrape copyrighted sites.
- It intentionally excludes items with missing, unclear, or other license metadata.
- PDF-only and JP2-only scans are not supported yet; an item needs individual page image files.
- The Internet Archive's metadata and file availability vary by item. Some search results may therefore fail to open as a chapter.
- This is a community source for Paperback 0.8, not an official Paperback extension.

## Install
Once GitHub Pages publishing succeeds, add this repository URL in Paperback:

`https://hdtap.github.io/-paperback-comics/0.8`

The exact URL depends on the GitHub Pages setting and repository name. Check **Settings → Pages** if GitHub Pages is not already enabled.

## Build
```sh
npm install
npm run bundle
```

Uses Paperback 0.8 toolchain/types `0.8.0-alpha.47`.
