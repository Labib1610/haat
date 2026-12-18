# seed-images: real product photos

Photos in this folder replace the generated artwork when you run `npm run seed`.
A photo is matched to a product by **file name = product slug**, for example
`lotus-pond-nakshi-kantha-throw.jpg`. `.jpg`, `.jpeg`, `.png` and `.webp` all work.

## Option A: download the pre-selected photos (one command)

`sources.json` already lists free-licence Wikimedia Commons photos for 24 products.

```bash
npm run images      # from the repo root: downloads them + records credits
npm run seed        # loads them into the shop
```

The photographer and licence of each photo are saved in `credits.json` and shown
under the image on the product page (Commons licences such as CC BY-SA require this).

## Option B: add your own photos

1. Open `IMAGE_GUIDE.md`. It lists every product, the exact file name to use, and search
   links to Pexels, Unsplash and Wikimedia Commons.
2. Download a photo you are allowed to use (Pexels and Unsplash photos are free, no
   attribution needed).
3. Rename it to the product's file name and drop it here.
4. Run `npm run seed`.

To credit a photo you added by hand, put an entry in `credits.json`:

```json
"leather-messenger-bag": { "credit": "Photo: Jane Doe on Unsplash", "source": "https://unsplash.com/photos/..." }
```

## Notes

- Commit this folder to Git so everyone who clones the project gets the same photos.
- Keep files under ~500 KB (1200 px wide is plenty) so pages stay fast.
- Products without a photo keep their generated artwork, so the shop never shows a broken image.
