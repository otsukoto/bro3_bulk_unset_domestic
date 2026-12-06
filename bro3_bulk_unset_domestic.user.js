// ==UserScript==
// @name         ブラウザ三国志 内政官一括解除ボタン（内政画面版）
// @namespace    bro3_bulk_unset_domestic
// @include      https://*.3gokushi.jp/card/domestic_setting.php*
// @include      http://*.3gokushi.jp/card/domestic_setting.php*
// @description  内政設定画面の空白枠に「内政のみ一括解除」と「解除＋ファイル下げ」の2つのボタンを追加します
// @version      1.3.0
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    const BASE_URL = location.protocol + '//' + location.hostname;
    const INTERVAL_MS = 300; // サーバー負荷軽減用の待機時間(ms)

    function getSessionId() {
        const match = document.cookie.match(/(?:^|;\s*)SSID=([^;]*)/);
        return match ? match[1] : '';
    }

    function sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    // 標準UIに合わせたボタンスタイルを追加
    function addStyles() {
        const style = document.createElement('style');
        style.textContent = `
            .bro3-bulk-btn {
                cursor: pointer;
                background: linear-gradient(to bottom, #f7f7f7 0%, #e5e5e5 100%);
                border: 1px solid #767676;
                border-radius: 2px;
                color: #000;
                font-size: 11px;
                font-weight: normal;
                padding: 2px 6px;
                line-height: 1.4;
                font-family: inherit;
            }
            .bro3-bulk-btn:hover:not(:disabled) {
                background: linear-gradient(to bottom, #eeeeee 0%, #dcdcdc 100%);
                border-color: #555;
            }
            .bro3-bulk-btn:active:not(:disabled) {
                background: #dcdcdc;
            }
            .bro3-bulk-btn:disabled {
                opacity: 0.6;
                cursor: default;
            }
        `;
        document.head.appendChild(style);
    }

    // 内政設定画面の「内政元選択」テーブルの空白セルにボタンを2つ配置
    function init() {
        const tables = document.querySelectorAll('table');
        let targetTable = null;

        for (const table of tables) {
            if (table.textContent.includes('内政元選択')) {
                targetTable = table;
                break;
            }
        }
        if (!targetTable) return;

        addStyles();

        const wrapper = document.createElement('div');
        wrapper.id = 'bulk_drop_domestic_wrap';
        wrapper.style.cssText = 'text-align: center; padding: 2px;';

        const btnRow = document.createElement('div');
        btnRow.style.cssText = 'display: flex; justify-content: center; gap: 4px; flex-wrap: wrap;';

        // ボタン1：内政のみ解除（デッキには残す）
        const btnUnsetOnly = document.createElement('input');
        btnUnsetOnly.type = 'button';
        btnUnsetOnly.id = 'bulk_unset_only_btn';
        btnUnsetOnly.className = 'bro3-bulk-btn';
        btnUnsetOnly.value = '内政のみ解除';

        // ボタン2：内政解除＋ファイルに下げる
        const btnDrop = document.createElement('input');
        btnDrop.type = 'button';
        btnDrop.id = 'bulk_drop_domestic_btn';
        btnDrop.className = 'bro3-bulk-btn';
        btnDrop.value = '解除 / 下げる';

        const statusDiv = document.createElement('div');
        statusDiv.id = 'bulk_drop_domestic_status';
        statusDiv.style.cssText = 'color: #c00; font-size: 11px; font-weight: bold; margin-top: 2px;';

        btnRow.appendChild(btnUnsetOnly);
        btnRow.appendChild(btnDrop);
        wrapper.appendChild(btnRow);
        wrapper.appendChild(statusDiv);

        // テーブル内の空白セル（ラジオボタンも文字もないtd）を探す
        const cells = targetTable.querySelectorAll('td');
        let emptyCell = null;
        for (const cell of cells) {
            const hasInput = cell.querySelector('input') !== null;
            const text = cell.textContent.replace(/[\s\u00A0]/g, '');
            if (!hasInput && text === '') {
                emptyCell = cell;
                break;
            }
        }

        if (emptyCell) {
            emptyCell.appendChild(wrapper);
        } else {
            // 拠点数が4の倍数で空白セルがない場合はテーブル直下に配置
            btnRow.style.justifyContent = 'flex-end';
            wrapper.style.textAlign = 'right';
            wrapper.style.marginTop = '4px';
            targetTable.parentNode.insertBefore(wrapper, targetTable.nextSibling);
        }

        const allButtons = [btnUnsetOnly, btnDrop];
        btnUnsetOnly.addEventListener('click', () => startBulkUnset(allButtons, statusDiv, false));
        btnDrop.addEventListener('click', () => startBulkUnset(allButtons, statusDiv, true));
    }

    // 裏でデッキ画面を取得し、内政セット済みの全拠点IDを収集
    async function fetchDomesticVillages() {
        const res = await fetch(`${BASE_URL}/card/deck.php`, { credentials: 'same-origin' });
        const html = await res.text();
        const doc = new DOMParser().parseFromString(html, 'text/html');

        const cards = doc.querySelectorAll("#cardListDeck div[class^='cardColmn'], #cardListDeck .deck-all-card");
        const villageIds = [];

        cards.forEach(card => {
            if (card.textContent.indexOf('内政セット済') === -1) return;

            const links = card.querySelectorAll("a[href*='village_change.php']");
            for (const link of links) {
                const href = link.getAttribute('href') || '';
                const match = href.match(/village_change\.php\?village_id=(\d+)(?:&|$)/);
                if (match && !villageIds.includes(match[1])) {
                    villageIds.push(match[1]);
                    break;
                }
            }
        });

        return villageIds;
    }

    // 1拠点分の処理（dropFromDeckがtrueならファイルに下げるまで実行）
    async function unsetSingleVillage(villageId, ssid, dropFromDeck) {
        // 1. 拠点移動しつつ内政設定画面を取得し、内政中カードIDを特定
        const changeUrl = `${BASE_URL}/village_change.php?village_id=${villageId}&from=menu&page=${encodeURIComponent(BASE_URL + '/card/domestic_setting.php?village_id=' + villageId)}`;
        const res1 = await fetch(changeUrl, { credentials: 'same-origin' });
        const html1 = await res1.text();
        const doc = new DOMParser().parseFromString(html1, 'text/html');

        const modes = doc.querySelectorAll("input[name='mode']");
        let cardId = null;
        for (const modeInput of modes) {
            if (modeInput.value === 'u_domestic') {
                const parentForm = modeInput.closest('form') || modeInput.parentElement;
                const idInput = parentForm ? parentForm.querySelector("input[name='id']") : null;
                if (idInput) {
                    cardId = idInput.value;
                    break;
                }
            }
        }

        if (!cardId) {
            return { ok: false, reason: '内政カードID取得失敗' };
        }

        await sleep(INTERVAL_MS);

        // 2. 内政官の解除
        const domesticUnsetUrl = `${BASE_URL}/card/domestic_setting.php?mode=u_domestic&id=${encodeURIComponent(cardId)}`;
        await fetch(domesticUnsetUrl, { credentials: 'same-origin' });

        // 3. ファイルに下げる場合のみデッキ解除を実行
        if (dropFromDeck) {
            await sleep(INTERVAL_MS);

            const formData = new URLSearchParams();
            formData.append('ssid', ssid);
            formData.append('mode', 'unset');
            formData.append('target_card', cardId);

            await fetch(`${BASE_URL}/card/deck.php`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: formData.toString()
            });
        }

        return { ok: true };
    }

    // 一括実行制御
    async function startBulkUnset(buttons, statusDiv, dropFromDeck) {
        buttons.forEach(b => b.disabled = true);
        statusDiv.textContent = '内政官を確認中...';

        let villageIds = [];
        try {
            villageIds = await fetchDomesticVillages();
        } catch (e) {
            console.error('デッキ情報の取得に失敗:', e);
            alert('デッキ情報の取得に失敗しました。');
            buttons.forEach(b => b.disabled = false);
            statusDiv.textContent = '';
            return;
        }

        if (villageIds.length === 0) {
            alert('現在、内政セット済みの武将はいません。');
            buttons.forEach(b => b.disabled = false);
            statusDiv.textContent = '';
            return;
        }

        const actionText = dropFromDeck
            ? '一括で解除し、ファイルに下げますか？'
            : '一括で解除しますか？（武将はデッキに残ります）';

        if (!confirm(`全 ${villageIds.length} 拠点の内政官を${actionText}`)) {
            buttons.forEach(b => b.disabled = false);
            statusDiv.textContent = '';
            return;
        }

        const ssid = getSessionId();
        let successCount = 0;

        for (let i = 0; i < villageIds.length; i++) {
            const vid = villageIds[i];
            statusDiv.textContent = `処理中... (${i + 1} / ${villageIds.length})`;
            try {
                const result = await unsetSingleVillage(vid, ssid, dropFromDeck);
                if (result.ok) successCount++;
            } catch (e) {
                console.error(`拠点ID:${vid} の解除中にエラー:`, e);
            }
            if (i < villageIds.length - 1) {
                await sleep(INTERVAL_MS);
            }
        }

        statusDiv.textContent = `完了 (${successCount}/${villageIds.length}) 更新中...`;
        setTimeout(() => {
            location.reload();
        }, 500);
    }

    init();
})();