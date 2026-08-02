"use strict";

window.RelayHub = window.RelayHub || {};

RelayHub.logView = (() => {
    let listElement = null;
    let paused = false;

    let filters = new Set([
        RelayHub.LogLevel.VERBOSE,
        RelayHub.LogLevel.WARNING,
        RelayHub.LogLevel.ERROR
    ]);

    function formatTime(date) {
        return date.toLocaleTimeString(
            [],
            {
                hour12: false,
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit"
            }
        );
    }

    function escapeHtml(value) {
        return String(value)
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;")
            .replaceAll('"', "&quot;")
            .replaceAll("'", "&#039;");
    }

    function createEntryElement(entry) {
        const row = document.createElement("div");

        row.className =
            `log-entry log-${entry.level}`;

        row.title =
            entry.level.toUpperCase();

        row.innerHTML = `
            <span class="log-time">
                ${formatTime(entry.timestamp)}
            </span>

            <span class="log-source">
                ${escapeHtml(entry.source)}
            </span>

            <span class="log-message">
                ${escapeHtml(entry.message)}
            </span>
        `;

        return row;
    }

    function enforceDomLimit() {
        if (!listElement) {
            return;
        }

        const maximumEntries =
            RelayHub.logService
                .getMaximumEntryCount();

        while (
            listElement.children.length >
            maximumEntries
        ) {
            listElement.lastElementChild?.remove();
        }
    }

    function renderEntry(entry) {
        if (
            !listElement ||
            paused ||
            !filters.has(entry.level)
        ) {
            return;
        }

        /*
         * Newest messages are inserted at the top.
         * No automatic scrolling is needed.
         */
        listElement.prepend(
            createEntryElement(entry)
        );

        enforceDomLimit();
    }

    function rebuild() {
        if (!listElement) {
            return;
        }

        listElement.innerHTML = "";

        const entries =
            RelayHub.logService.getEntries();

        /*
         * The service stores entries oldest-to-newest.
         * Render in reverse order so newest remains at the top.
         */
        for (
            let index = entries.length - 1;
            index >= 0;
            index -= 1
        ) {
            const entry = entries[index];

            if (filters.has(entry.level)) {
                listElement.appendChild(
                    createEntryElement(entry)
                );
            }
        }

        listElement.scrollTop = 0;
        enforceDomLimit();
    }

    function initialize() {
        listElement =
            document.getElementById(
                "system-log-entries"
            );

        RelayHub.eventBus.subscribe(
            "logEntryAdded",
            renderEntry
        );

        RelayHub.eventBus.subscribe(
            "logCleared",
            () => {
                if (listElement) {
                    listElement.innerHTML = "";
                }
            }
        );

        document
            .getElementById("log-clear-button")
            .addEventListener(
                "click",
                () => RelayHub.logService.clear()
            );

        document
            .getElementById("log-pause-button")
            .addEventListener(
                "click",
                event => {
                    paused = !paused;

                    event.currentTarget.textContent =
                        paused ? "Resume" : "Pause";

                    if (!paused) {
                        rebuild();
                    }
                }
            );

        document
            .querySelectorAll("[data-log-filter]")
            .forEach(button => {
                button.addEventListener(
                    "click",
                    () => {
                        const level =
                            button.dataset.logFilter;

                        if (filters.has(level)) {
                            filters.delete(level);
                            button.classList.add(
                                "inactive"
                            );
                        } else {
                            filters.add(level);
                            button.classList.remove(
                                "inactive"
                            );
                        }

                        rebuild();
                    }
                );
            });

        document
            .getElementById(
                "log-collapse-button"
            )
            .addEventListener(
                "click",
                event => {
                    const body =
                        document.getElementById(
                            "system-log-body"
                        );

                    body.hidden = !body.hidden;

                    event.currentTarget.textContent =
                        body.hidden
                            ? "Expand"
                            : "Collapse";
                }
            );
    }

    return { initialize };
})();
