# WistList

## [Try your own wishlist →](https://karihehw.github.io/WistList/)

No install, account or credit card. Choose from seven personal styles or three wedding invitations. Tap any gift to explore.

1. Click **Make it yours** and type your name.
2. Click **Start fresh** to replace the examples, or **+ Add gift** to keep them. Enter a gift name, choose a picture and optionally paste the shop link. Click **Add gift**.
3. Click **Preview my list**. Return to **Make it yours** to edit a gift by name or remove it with ×.

4. Click **Share ↗** and paste the copied link into a message. Friends can browse and open shop links without an account.

Your draft stays in this browser. Each link contains a view-only snapshot. Share a new link after edits. Anyone with the link can read it, so leave private information out. The preview simulates claims and notes. Friends cannot reserve gifts on a snapshot.

### Want your AI assistant to do it?

> Open https://karihehw.github.io/WistList/ in my browser. Click Make it yours and Start fresh. Use my name and gifts below. Choose the closest illustration for each gift, keep my shop links, and show me the preview. Click Share and give me the link. No deployment needed.

If you need shared reservations, open More options in the editor, download the list and ask your coding assistant to deploy a separate copy with your file as public/wishlist.json and persistent storage.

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
| Wedding Registry · names, date, welcome message and gifts | wedding |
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

## Live lists and wedding registries

GitHub Pages provides a snapshot demo. On the Node service, open `/?create` or `/?create&theme=wedding`. Choose **Make it yours**, enter the names together (for example Alex & Sam), and optionally set a date and message. Use **Start fresh** to replace the examples. Preview, then select **Create & share** once.

Send guests the guest link. Save the private editing link separately and share it only with a trusted co-editor. It grants access to edits and shared notes. There is no email recovery. Open **Edit list** to make changes on the existing URL. Keep claimed gifts on the list. A claim is a reservation, not proof of payment. Only the claiming browser can undo it. Active guest pages check for updates every four seconds outside the note editor.

Set `ALLOW_REGISTRIES=1` on a network-facing server to enable anonymous list creation. Local loopback previews enable it by default. Set `ALLOW_REGISTRIES=0` to disable it. Each list has separate data in the same SQLite database. Use one server process with a persistent private volume, HTTPS, backups and request limits at the proxy before opening creation to the public. Opening creation allows anonymous writes. The original single-list view remains at `/`. The notes command below applies to that single list.

## Deploy the service

Use a single Node or Docker service behind HTTPS with persistent storage. Static hosting alone cannot run the claims API. For Node set HOST=0.0.0.0, PORT to your provider’s port and DATA_DIR to a private writable persistent directory outside public. For Docker mount a persistent volume at /data writable by the node user.

```sh
docker build -t wistlist .
docker run -d --name wistlist -p 127.0.0.1:4174:4174 -v wistlist-data:/data wistlist
docker exec wistlist npm run notes
```

Back up your SQLite data before replacing a volume. Run `npm run notes` privately on the server to read shared notes. Surprise notes stay in the giver’s browser until shared. Undo depends on that browser’s saved key. Clearing browser data can lose access.

Anyone with the link can see the gift list and reserve gifts. Claims do not verify purchases. Share with trusted people. Keep addresses, personal messages and credentials out of the config and repo. This template has no address collection or email delivery.

## License

MIT for code and included artwork. [Cormorant Garamond](public/assets/cormorant-OFL.txt) is licensed under the SIL Open Font License. Caveat and Great Vibes retain their [Caveat license](public/assets/caveat-OFL.txt) and [Great Vibes license](public/assets/greatvibes-OFL.txt). DynaPuff retains its [SIL Open Font License](public/assets/dynapuff-OFL.txt).

</details>
