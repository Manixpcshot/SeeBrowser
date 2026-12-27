// A small modal used for the few places that need real input
// (adding a shortcut, creating / renaming a space, confirming a reset).
import { escapeHtml } from "../lib/util";
import { icon } from "../lib/dom";
import { t } from "../lib/i18n";
import { popLayer, pushLayer } from "./layers";

export interface ModalField {
  key: string;
  label: string;
  value?: string;
  placeholder?: string;
  mono?: boolean;
}

export interface ModalOptions {
  title: string;
  icon?: string;
  text?: string;
  fields?: ModalField[];
  emojis?: string[];
  colors?: string[];
  confirmLabel?: string;
  danger?: boolean;
}

export interface ModalResult {
  values: Record<string, string>;
  emoji?: string;
  color?: string;
}

export function openModal(options: ModalOptions): Promise<ModalResult | null> {
  return new Promise((resolve) => {
    const root = document.createElement("div");
    root.className = "layer center";
    const emojis = options.emojis ?? [];
    const colors = options.colors ?? [];
    let emoji = emojis[0] ?? "";
    let color = colors[0] ?? "";

    root.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true">
        <div class="modal-h">${options.icon ? icon(options.icon) : ""}<span>${escapeHtml(options.title)}</span></div>
        <div class="modal-body">
          ${options.text ? `<p class="modal-text">${escapeHtml(options.text)}</p>` : ""}
          ${(options.fields ?? [])
            .map(
              (field) => `
            <label class="modal-field">
              <span class="modal-label">${escapeHtml(field.label)}</span>
              <input class="modal-input" data-key="${escapeHtml(field.key)}" value="${escapeHtml(field.value ?? "")}"
                placeholder="${escapeHtml(field.placeholder ?? "")}" ${field.mono ? 'dir="ltr"' : ""} autocomplete="off" />
            </label>`,
            )
            .join("")}
          ${
            emojis.length
              ? `<div class="modal-field"><span class="modal-label">${escapeHtml(t("spaceEmoji"))}</span>
                   <div class="emoji-grid">${emojis
                     .map(
                       (choice, index) =>
                         `<button type="button" class="emoji-opt${index === 0 ? " is-active" : ""}" data-emoji="${escapeHtml(choice)}">${choice}</button>`,
                     )
                     .join("")}</div></div>`
              : ""
          }
          ${
            colors.length
              ? `<div class="modal-field"><span class="modal-label">${escapeHtml(t("spaceColor"))}</span>
                   <div class="swatches">${colors
                     .map(
                       (choice, index) =>
                         `<button type="button" class="sw${index === 0 ? " is-active" : ""}" data-color="${escapeHtml(choice)}" style="background:${escapeHtml(choice)}"></button>`,
                     )
                     .join("")}</div></div>`
              : ""
          }
        </div>
        <div class="modal-foot">
          <button class="btn ghost" data-act="cancel">${escapeHtml(t("cancel"))}</button>
          <button class="btn ${options.danger ? "danger" : "primary"}" data-act="ok">${escapeHtml(
            options.confirmLabel ?? t("save"),
          )}</button>
        </div>
      </div>`;

    document.getElementById("overlays")?.appendChild(root);
    pushLayer();
    requestAnimationFrame(() => root.classList.add("is-open"));

    const first = root.querySelector<HTMLInputElement>(".modal-input");
    window.setTimeout(() => first?.focus(), 60);

    const finish = (result: ModalResult | null) => {
      root.classList.remove("is-open");
      popLayer();
      document.removeEventListener("keydown", onKey, true);
      window.setTimeout(() => root.remove(), 160);
      resolve(result);
    };

    const collect = (): ModalResult => {
      const values: Record<string, string> = {};
      root.querySelectorAll<HTMLInputElement>(".modal-input").forEach((input) => {
        values[input.dataset.key ?? ""] = input.value.trim();
      });
      return { values, ...(emojis.length ? { emoji } : {}), ...(colors.length ? { color } : {}) };
    };

    root.querySelectorAll<HTMLElement>("[data-emoji]").forEach((button) =>
      button.addEventListener("click", () => {
        emoji = button.dataset.emoji ?? emoji;
        root.querySelectorAll("[data-emoji]").forEach((el) => el.classList.remove("is-active"));
        button.classList.add("is-active");
      }),
    );
    root.querySelectorAll<HTMLElement>("[data-color]").forEach((button) =>
      button.addEventListener("click", () => {
        color = button.dataset.color ?? color;
        root.querySelectorAll("[data-color]").forEach((el) => el.classList.remove("is-active"));
        button.classList.add("is-active");
      }),
    );

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        finish(null);
      } else if (event.key === "Enter") {
        event.preventDefault();
        finish(collect());
      }
    };
    document.addEventListener("keydown", onKey, true);

    root.querySelector('[data-act="cancel"]')?.addEventListener("click", () => finish(null));
    root.querySelector('[data-act="ok"]')?.addEventListener("click", () => finish(collect()));
    root.addEventListener("mousedown", (event) => {
      if (event.target === root) finish(null);
    });
  });
}
