import { Extension } from "@tiptap/core";
import { PluginKey } from "@tiptap/pm/state";
import { Suggestion, type SuggestionKeyDownProps, type SuggestionProps } from "@tiptap/suggestion";
import { filterCommands, type EditorCommand } from "./commands";

/** Menú `/`. Se dibuja con DOM nativo: los textos son fijos y se insertan como textContent. */
export function slashMenu(commands: EditorCommand[]) {
  return Extension.create({
    name: "slashMenu",
    addProseMirrorPlugins() {
      return [
        Suggestion<EditorCommand, EditorCommand>({
          pluginKey: new PluginKey("slashMenu"),
          editor: this.editor,
          char: "/",
          // Los nombres tienen varias palabras. Sin coincidencias el menú se oculta y Enter vuelve a ser normal.
          allowSpaces: true,
          allow: ({ state, range }) => state.doc.resolve(range.from).parent.type.name !== "codeBlock",
          // "a / b" es prosa, no una orden.
          items: ({ query }) => (query.startsWith(" ") ? [] : filterCommands(commands, query)),
          command: ({ editor, range, props }) => props.run(editor, range),
          render: () => {
            let el: HTMLDivElement | null = null;
            let props: SuggestionProps<EditorCommand, EditorCommand>;
            let index = 0;
            const draw = () => {
              if (!el) return;
              el.replaceChildren(...props.items.map((item, i) => {
                const b = document.createElement("button");
                b.type = "button";
                b.role = "option";
                b.ariaSelected = String(i === index);
                b.className = "menu-item";
                b.textContent = item.title;
                b.onmousedown = (e) => { e.preventDefault(); props.command(item); };
                return b;
              }));
              el.hidden = !props.items.length;
              const rect = props.clientRect?.();
              if (rect) {
                el.style.left = `${Math.min(rect.left, innerWidth - 270)}px`;
                const below = rect.bottom + 6;
                el.style.top = `${below + el.offsetHeight > innerHeight ? rect.top - el.offsetHeight - 6 : below}px`;
              }
              el.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
            };
            return {
              onStart: (p) => {
                props = p;
                index = 0;
                el = document.createElement("div");
                el.className = "menu slash-menu";
                el.role = "listbox";
                el.ariaLabel = "Insertar bloque";
                document.body.append(el);
                draw();
              },
              onUpdate: (p) => { props = p; index = 0; draw(); },
              onKeyDown: ({ event }: SuggestionKeyDownProps) => {
                if (!el) return false;
                const n = props.items.length;
                if (event.key === "Escape") { el.remove(); el = null; return true; }
                if (!n) return false;
                if (event.key === "ArrowDown") index = (index + 1) % n;
                else if (event.key === "ArrowUp") index = (index + n - 1) % n;
                else if (event.key === "Enter" || event.key === "Tab") { props.command(props.items[index]!); return true; }
                else return false;
                draw();
                return true;
              },
              onExit: () => { el?.remove(); el = null; },
            };
          },
        }),
      ];
    },
  });
}
