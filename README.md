# WistList

## [Try your own wishlist →](https://karihehw.github.io/WistList/)

No install, account or credit card. Switch between seven styles and tap any gift to explore.

1. Click **Make it yours** and type your name.
2. Click **Start fresh** to replace the examples, or **+ Add gift** to keep them. Enter a gift name, choose a picture and optionally paste the shop link. Click **Add gift**.
3. Click **Preview my list**. Return to **Make it yours** to edit a gift by name or remove it with ×.

Your preview stays in this browser. Claims are simulated and reset on reload. Nobody receives a note. Sharing the demo URL opens the sample for other people.

### Ready to share with friends?

Click **Download list** in the editor. Give the downloaded wishlist.json and this prompt to your AI coding assistant.

> Make my own copy of https://github.com/karihehw/WistList. Replace public/wishlist.json with my attached file. Check my gift links, run the tests and show me a preview. Help me publish a separate site with persistent storage for shared claims. Confirm any costs with me first. Keep my private information out of the repository.

To update your own site later, use the same browser to edit your list, download it again and ask your assistant to replace the existing list and restart the site, keeping the existing data volume.

<details>
<summary>Developer setup and hosting options</summary>

Copy this repo, install Node.js 24 or newer, run `npm start` and open [your local list](http://127.0.0.1:4174). No dependencies or API keys required. Run `npm test` to check claims and privacy with a temporary database.

| Style | Value for theme |
| --- | --- |
| Christmas Morning · painted tree and falling gifts | christmas |
| The Deck · swipe through cards and switch colors | deck |
| Somewhere · floating gifts in a dream landscape | somewhere |
| The Wish Archive · illustrated category folders | archive |
| The Sunday Edition · collectible postage stamps | sunday |
| Snow Globe · watercolor carousel with day and night lamps | snow |
| Still Life · minimalist objects | still |

Use the style menu or add `?theme=deck` to your homepage URL.

## Make it yours

Edit [public/wishlist.json](public/wishlist.json) and restart. Set name and theme. Each gift needs a unique lowercase id using letters, numbers or hyphens, a name and artwork. Keep IDs stable because claims follow IDs. Never reuse an old ID for a new gift.

Keep the sample sprite and object numbers to reuse the illustrations, or place your own transparent PNG or WebP in public/assets and set image to its filename. Add a category, description and optional store URL. For example, with mug.png installed, a gift entry could be

```json
{"id":"mug","name":"Blue mug","category":"Home","description":"For Sunday coffee.","image":"mug.png","url":"https://example.com/mug"}
```

Try this prompt with your coding assistant

> Read the README. Ask for my display name, style and gifts. Customize public/wishlist.json with my links and images. Keep private information out. Test the app and show me a local preview before deploying.

## Deploy one copy per wishlist

Use a single Node or Docker service behind HTTPS with persistent storage. Static hosting alone cannot run the claims API. For Node set HOST=0.0.0.0, PORT to your provider’s port and DATA_DIR to a private writable persistent directory outside public. For Docker mount a persistent volume at /data writable by the node user.

```sh
docker build -t wistlist .
docker run -d --name wistlist -p 127.0.0.1:4174:4174 -v wistlist-data:/data wistlist
docker exec wistlist npm run notes
```

Back up your SQLite data before replacing a volume. Run `npm run notes` privately on the server to read shared notes. Surprise notes stay in the giver’s browser until shared. Undo depends on that browser’s saved key. Clearing browser data can lose access.

Anyone with the link can see the gift list and reserve gifts. Claims do not verify purchases. Share with trusted people. Keep addresses, personal messages and credentials out of the config and repo. This template has no address collection or email delivery.

## License

MIT for code and included artwork. [Cormorant Garamond](public/assets/cormorant-OFL.txt) is licensed under the SIL Open Font License. DynaPuff retains its [SIL Open Font License](public/assets/dynapuff-OFL.txt).

</details>
