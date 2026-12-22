---
title: A tour of the editor
description: Look at a workspace and change it from your browser.
---

# A tour of the editor

`topo serve` opens your workspace as a page on your own computer. You see the diagrams, click around, and change things without opening a text editor.

```sh
topo serve my-shop
```

Open the address it prints, usually `http://127.0.0.1:4321/`. If 4321 is busy, add `--port 5000`.

![The Topologue editor open on an online shop. A list of the workspace is on the left, the container diagram is in the middle with the Orders service chosen, and its details are on the right.](../assets/editor.png)

## The three parts of the page

- **Left: everything in the workspace.** Teams, people, software, contracts and more, in groups. Type in the box to find something.
- **Middle: the diagram.** Tabs along the top switch views. With many views, press **Views** and type part of a name.
- **Right: the inspector.** Three tabs: **Details**, **Edit** and **Problems**.

## Look around

Click a box. The inspector shows what it is, who owns it, what it connects to, what uses it, and which flows it appears in. Press **Zoom to it** to fill the view with the box. Press **Clear** to go back.

The side panel lists each kind of connection under its own name: **Connects to**, **Used by**, **Depends on**, **Needed by**, **Part of**, **Has parts**, **Owns** and **Runs on**. **Contained in** and **Opens into** list the boxes a layer up and down that you can open.

### Follow the connections

Open **Follow the connections** at the bottom of the details. Choose a direction (**Both ways**, **Used by** or **Uses**), how many steps (**1 step**, **2 steps**, **3 steps** or **All**) and which kinds of connection to follow. The list shows everything within that distance, grouped by kind, with the nearest first. A name in the list opens that box. The page starts with the two kinds a saved diagram draws by default, **Connects to** and **Depends on**; tick **Part of**, **Owned by** or **Runs on** to follow those too. Press **Draw it on the picture** to see the same thing as a diagram: the picture is replaced by one called **Around** the box, drawn on the spot and not saved. While it is on screen, changing the direction, the steps or the kinds redraws it, **[** and **]** show fewer or more steps, **c** centres it on the box you have chosen, and **Esc** closes it and puts the diagram you came from back. A trail above the picture shows the boxes you have centred on; click a name in it, or press **Back**, to return to one. When the list is what you wanted, press **Add this as a diagram**: the **Edit** tab opens with a card filled in, and a `neighbourhood` diagram is written to your text when you save. Keyboard: Tab to the controls and press Enter or Space on a button; every button says whether it is on. In the drawn picture the arrow keys move between boxes and Enter chooses one.

For an API, the **Details** tab reads like a reference page. Click an operation to see its parameters, request and responses.

## Make a new workspace

Open a folder of workspaces (run `topo serve` with no workspace, or give it a folder). Press **New workspace** beside the **Workspace** menu, give it a folder name and a title, and press **Create**. Topologue writes a small starter workspace and opens it, and you can change it from there. In an empty folder the page shows the same form on its own.

## Change something

Open **Edit**. You see the text of your workspace in colour, and the picture follows what you type. A line under the text says what comes next, and suggestions appear as you type: **Tab** takes one, **Escape** dismisses it.

If you would rather not type, use the buttons above the text. They change with the diagram you are looking at: the landscape offers **Person**, **System**, **External system** and **Connection**, and a container diagram offers what lives inside its system. Click a box in the picture and its own buttons appear, such as **Connection from Customer**.

Each button opens a card. It asks for what the change needs and shows **This will write:** with the exact text before anything is written:

- **Add a box**
- **Add a connection**
- **Add a step**
- **Add a fact about a box**
- **Add a diagram**
- **Add a rule**
- **Record a decision**
- **Rename a box**
- **Remove a box**

A mistake in the text is marked in the margin and underlined, with its line and column in the **Problems** list under the text. A misspelt name offers a button that fixes it. While there is a mistake, the picture keeps showing the last text that worked. A small **i** in the margin is only a note, such as a system with no owner; it never stops you saving. Put the caret on a marked line and the line under the text says what the mark is.

Nothing reaches your files until you press **Save to files** (or **Ctrl+S**). **Discard** throws your unsaved text away, and **Undo** and **Redo** step through your typing, cards and fixes. **Autosave** saves for you, once the text has no problems, if you turn it on.

An empty workspace asks three questions and writes your first diagram.

## Move a box

Drag a box to put it where you want it. On a touch screen, tap it to choose it, then drag. From the keyboard, focus a box and press **Shift** with an arrow key. Topologue keeps the place in a file called `topo.layout.json` beside your `workspace.topo`, and every export that draws the diagram uses it. The lines joined to the box follow it while you drag, and the page redraws them fully when you let go. Press **Auto-arrange this diagram** in the **Edit** tab to put the diagram you are looking at back to automatic placement, and **Undo last save** to take a move back. The language reference describes the file.

## Add a diagram, a rule or a decision

Use **More** above the text. **Add a diagram** asks for the type and what it is about. **Add a rule** asks for a name, a sentence, deny relationship or require element, a condition such as `target.kind == datastore`, and how serious a breach is. **Record a decision** links a Markdown decision file to the parts of the workspace it affects.

## Safe by design

- The page is only reachable from your own computer.
- Every change needs a key that only the page knows.
- Topologue refuses a change that would break the workspace, and tells you why.
- Save writes real files. Serve a copy while you learn: `topo examples --out playground` writes one, and `topo serve playground` opens it with a **Workspace** menu in the header to switch between every example.

> **What the editor cannot do yet**
>
> The editor does not change OpenAPI or AsyncAPI files either, by design: edit them in your own tool, and the page notices the saved file, loads it again and redraws within a couple of seconds. Undo remembers your last 50 saves, and only while the server runs. The editor has been tested with scripted browser checks, and we want to hear what breaks when a person uses it.

The full list of keys and gestures is in the [user guide](../user-guide.md#explore-the-interactive-page).
