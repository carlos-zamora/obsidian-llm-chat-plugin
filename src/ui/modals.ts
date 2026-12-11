import { ButtonComponent, Modal, TextComponent, type App } from 'obsidian';

/**
 * Obsidian's own modal button row: right-aligned, no separator. A `Setting` here would draw a
 * top border and push its control into the right-hand column.
 */
function buttonRow(parent: HTMLElement): HTMLElement {
	return parent.createDiv({ cls: 'modal-button-container' });
}

/** Asks for one line of text. Resolves null when cancelled. */
export function promptText(app: App, title: string, initial = '', placeholder = ''): Promise<string | null> {
	return new Promise((resolve) => {
		let done = false;
		const modal = new (class extends Modal {
			onOpen() {
				this.setTitle(title);
				this.modalEl.addClass('llm-prompt-modal');
				const input = new TextComponent(this.contentEl).setValue(initial).setPlaceholder(placeholder);
				input.inputEl.addClass('llm-wide-input');
				input.inputEl.setAttr('aria-label', title);
				input.inputEl.addEventListener('keydown', (e) => {
					if (e.key === 'Enter' && !e.isComposing) {
						e.preventDefault();
						finish(input.getValue());
					}
				});
				window.setTimeout(() => input.inputEl.select(), 0);

				const row = buttonRow(this.contentEl);
				new ButtonComponent(row).setButtonText('Cancel').onClick(() => finish(null));
				new ButtonComponent(row)
					.setButtonText('Save')
					.setCta()
					.onClick(() => finish(input.getValue()));
			}
			onClose() {
				if (!done) resolve(null);
			}
		})(app);
		const finish = (v: string | null) => {
			done = true;
			resolve(v);
			modal.close();
		};
		modal.open();
	});
}

export interface Choice<T extends string> {
	value: T;
	label: string;
	cta?: boolean;
}

/** Shows a message with buttons. Resolves the chosen value, or null when dismissed. */
export function choose<T extends string>(app: App, title: string, message: string, choices: Choice<T>[]): Promise<T | null> {
	return new Promise((resolve) => {
		let done = false;
		const modal = new (class extends Modal {
			onOpen() {
				this.setTitle(title);
				this.contentEl.createEl('p', { text: message });
				const row = buttonRow(this.contentEl);
				for (const c of choices) {
					const b = new ButtonComponent(row).setButtonText(c.label).onClick(() => {
						done = true;
						resolve(c.value);
						this.close();
					});
					if (c.cta) b.setCta();
				}
			}
			onClose() {
				if (!done) resolve(null);
			}
		})(app);
		modal.open();
	});
}
