// Renders the internal page of a tab into the page container.
import type { Tab } from "../lib/types";
import { renderAbout } from "./about";
import { renderBookmarks } from "./bookmarks";
import { renderDownloads } from "./downloads";
import { renderHistory } from "./history";
import { disposeResults, renderResults } from "./results";
import { disposeNewTab, renderNewTab } from "./newtab";
import { renderSettings } from "./settings";
import { renderShortcuts } from "./shortcuts";

export function renderPage(root: HTMLElement, tab: Tab): void {
  disposeNewTab();
  disposeResults();
  switch (tab.page) {
    case "settings":
      void renderSettings(root);
      return;
    case "history":
      renderHistory(root, tab);
      return;
    case "bookmarks":
      renderBookmarks(root, tab);
      return;
    case "downloads":
      renderDownloads(root);
      return;
    case "about":
      void renderAbout(root);
      return;
    case "results":
      renderResults(root, tab);
      return;
    case "shortcuts":
      renderShortcuts(root);
      return;
    default:
      renderNewTab(root, tab);
  }
}
