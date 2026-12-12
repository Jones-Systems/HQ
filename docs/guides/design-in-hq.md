# Review a design in HQ

Open **Design → Projects** on desktop. Choose **All projects** to return to the gallery.
For screenshots, click **Add screen folder**. For a website, open its project or click **New project**.
With no saved projects, try **Explore the sample workspace**.

To browse repositories, open **Repository folders** and choose their parent
folder. Place a PNG, JPEG or WebP image of up to 2 MiB in each project as
`.hq/preview.png`, `.hq/preview.jpg`, `.hq/preview.jpeg` or `.hq/preview.webp`.
HQ uses the first supported file in that order. If sources change in Settings
or HQ detects that a folder has gone offline, names can remain without
images. If one image changes, only that preview needs a new scan. Use **Refresh** in
**Repository folders** to check the files again. Use **Add screen folder**
to bring in editable screen versions.

## Bring in two screens

Ask whoever builds your app for a [screen build folder](../design/studio-builds.md#publish-from-an-apps-build-script). Follow along with any two screens. This example uses Tideline, a ferry app.

```text
Screens/
  Tideline/
    .hq/builds/sailing-1/
      manifest.json
      Harbor.png
      Crossings.png
```

1. Select `Screens` and click **Add folder**. HQ checks projects directly inside it for updates. Use only images you have permission to store.
2. Under **Screen folders**, find Tideline. Keep the suggested name, choose **Rename** or pick an existing project. Click **Add & sync** to open it.

Loose PNGs work too. Change requests need the actual build or commit recorded as `sourceRevision` in `manifest.json`.

If **Sync paused** appears, check that the original project folder is still there. A different folder with the same name needs a new connection. Restore the original and click **Refresh screens**, or choose **Stop syncing** and connect the replacement to the project you want. Your saved screens stay in HQ.

### Using a website

1. For a new project, enter **Project name** and click **Create project**. Choose **Link a website**.
2. In **Website address**, enter a public HTTPS or local development address without login details or query parameters. For change requests, fill in **Revision (optional)** with the actual build or commit. Click **Save link**.
3. **Open preview** runs the site's code with network access. Open only trusted sites. Check the screen for private details, then click **Capture → Review** (named **Review capture**).
4. Use **Back to preview** to capture another screen, then **Close preview**. If opening fails, check that the site is running and use **Edit link** to verify the address.

### Using the sample

Open **Larkspur Tea Co.**, a fictional shop. Under **Flows → Saved flows**, pick **Buy a tin (mobile)**. Try **Player → Links** and click *Shop Earl Grey*. **Leave sample** discards session changes and returns to your workspace.

## Arrange the board

1. In Tideline, select a Harbor version and click **Place on canvas**. Return to **Projects** and repeat for Crossings. **Open canvas** brings you back later.
2. Click **Fit all**. Drag a card to move it or a corner to resize it. Select a frame and press F2 or double-click it. Type a caption. Enter saves it and Escape cancels.
3. Drag from empty space across both cards. Drag either one to move them together. Try **Group**, **Ungroup** and **Undo**. Click one card without dragging to work on it alone.

## Make the button work

1. Select Harbor, then Shift-click Crossings. Click **Create flow** (Shift+F). The editor starts with the selected versions in selection order.
2. Enter *Plan an island day* in **Flow name**. Use **Earlier** or **Later** to change the order. Select Harbor and choose **Set as start** if it isn't already the start. Click **Create flow**.
3. On the canvas, select Harbor alone. Click **Link** (named **Link from here**) and click Crossings. Choose the flow if asked. In **Set hotspot**, draw around *See crossings* and click **Save link**.
4. Select Harbor and click **Play from here**. Pick *Plan an island day* if several flows use this version. Turn on **Links** and click the highlighted button. Check that Crossings opens. To adjust the hotspot, link the same pair again, redraw and click **Save hotspot**.

Use **Next** and **Back** to follow the saved order. A hotspot can jump to a different step. **Link on board** (Shift+C) draws a line for planning only.

For a quick look before creating a flow, **Quick play** uses the selected version and the latest capture of each other view. Choose **Save as flow** to keep those versions together.

## Pin feedback to the timetable

1. On Crossings, click **Comment** in playback or select the version in Projects and click **Annotate**. Expand the version and dimensions to verify **Location**, **Revision** and **Capture**.
2. With **Comment** selected, click the midday sailing or drag around its time. In **Note for A** (the first mark), type “Move the midday departure from 12:30 to 12:45.” Press Tab and check the letter on the image.
3. For a mockup, choose **Visual edit** here or on the selected Canvas frame. Draw over the time, or **Mock up area** for a selected region. Enter `12:45` in **Replacement text**. Compare **Original** and **Mockup**. In **Mockup**, click **Save visual edit**. This adds a separate mark and leaves the capture and site unchanged.
4. Choose the note (**Select annotation A**) or the mockup by letter. Click **Create request** to draft a private request for that mark, then **Open in Requests**.

If a mark's save is unclear, use **Check save**. If a draft might already exist, look in **Requests** before creating another.

**In a website preview**, choose **Review capture → Mark capture → Region**. Drag a box, enter a **Comment** and click **Save comment**. Check the comments to include, fill in **Change proposal** and choose **Save unsent request → Open Requests**.

## Keep your edits if another window saves first

If Quit pauses after a conflicting save, choose **Reconcile → Review saved version**. Compare both drafts. Use **Copy local draft** or select the text you need and keep it somewhere private. Once you have checked the copy, choose **Discard my edits and use saved version**. If another window changed the request again, repeat the comparison. When Freeze and Revise overlapped, HQ keeps both records and the request stays read-only.

## Send manually in Jones Code

For first use, open **Settings → Projects & Jones → Save a connection…**. Enter **Environment label** and a trusted **Jones server URL**, then click **Save Jones connection → Authorize in browser…**. Verify the environment before granting access.

1. In **Project tools → Requests**, choose **Inspect source**. Match the version, revision and comment to the original. Try **Hide marks**, then press Escape. Check **Title** and **What should change**. Leave the destination unassigned and attachments unselected. Click **Review handoff**.
2. Review **Includes someone else’s feedback** and **Could remove data or access** separately. Check each that applies. Outside feedback can go through a ready Dispatcher or stay as text. For your own feedback, use **Choose another thread → Jones Code project → Thread to check**.
3. Verify **Destination** and check **Text to copy** for private details. **Freeze, copy and open thread** saves this version locally, copies text with capture references and asks Jones Code to open the thread. Images stay in HQ. For an already frozen version, the button reads **Copy and open thread**.
4. **In Jones Code**, confirm the project and thread, paste, review and send when ready. With Dispatcher, verify the proposed coding thread before approving the route. If delivery is unclear, check the thread before resending.

Without a verified destination, choose **Copy review text only → Freeze and copy text**. Copying can succeed even if opening fails. Check the clipboard and thread separately. Neither action sends a message.

## Compare the next build

Keep filenames stable under `Tideline/.hq/builds/sailing-2/`. Use increasing build numbers such as `sailing-2` and `sailing-10`. HQ can recognize a later release even after the source removes the previous folder. If HQ cannot verify the order, reconnect the previous build and refresh once. In **Projects → All projects**, click **Refresh screens** and reopen Tideline. The flow and marks stay on the original versions.

1. Choose **Compare → Side by side**. Use **Add panel** or each panel's **Version** menu to show both Crossings versions.
2. In **Details → Role**, set the earlier one to **Baseline**, the later one to **Candidate** and any others to **Reference**. Choose **Swipe** and drag the divider across the time.

To update the walkthrough, open **Flows**, choose *Plan an island day* and click **Edit flow**. Select Crossings, click **Replace version** and choose the revised timetable. Expand **Version ID** to check the exact capture, then click **Save changes**. Replay the button. The step keeps its order, links and start setting. Feedback stays on the version you marked.

If the folder goes offline, reconnect it and refresh. Under **Screen folders**, **Stop syncing** disconnects one collection and **Forget folder** removes the folder connection. Both keep saved versions.

## Keep a reference

Open **Inspiration → References**. Drop one public link into the library or click **Save link** and enter a **Source URL**. Review the address, add **Notes (optional)** and click **Save link**. HQ keeps a bookmark without visiting the page. In its details, choose **New collection**, name it and click **Create and add**.

For images you have permission to store, drop screenshots into References and review their sources before import. Use **Import packet** for a prepared set of references, annotations and rights information.

## Schedule the review in Work

1. Linked cards need an online Planner with HQ link support. In **Settings → Social & Work**, choose **Check connection** on the Work row.
2. In **Design → Project tools → Requests**, open the saved, named request and click **Plan review**. Choose **Open card** for a match. Otherwise, check the project, keep the title *Review design request* and click **Create in Work**. Request text and attachments stay in Design. If the save is unclear, check Work before trying again.
3. In **Work → Weekly plan**, find the undated card under **Backlog**. Click **Set time**, choose **Day**, **Start time** and **Minutes**, check the time zone and overlaps, then click **Schedule**. Check the saved time beside **Plan for…**. Press F8 for the confirmation and **Undo**. Choose **View hours** to see the block in the calendar.
4. On the card, click **Open** beside **Design request** to return. Scheduling and following links start no work.
