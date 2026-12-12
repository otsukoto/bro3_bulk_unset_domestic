// ==UserScript==
// @name         ブラウザ三国志 内政官一括解除ボタン（内政画面・施設画面版）
// @namespace    bro3_bulk_unset_domestic
// @include      https://*.3gokushi.jp/card/domestic_setting.php*
// @include      http://*.3gokushi.jp/card/domestic_setting.php*
// @include      https://*.3gokushi.jp/facility/facility.php*
// @include      http://*.3gokushi.jp/facility/facility.php*
// @description  内政設定画面に全拠点一括解除ボタンを、施設画面に現在拠点のみの内政官解除ボタンを追加します
// @version      1.5.1
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    const BASE_URL = location.protocol + '//' + location.hostname;
    const INTERVAL_MS = 300; // サーバー負荷軽減用の待機時間(ms)
    const SKIP_CONFIRM_KEY = 'bro3_bulk_unset_skip_confirm';

    function getSessionId() {
        const match = document.cookie.match(/(?:^|;\s*)SSID=([^;]*)/);
        return match ? match[1] : '';
    }

    function sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    // 標準UIに合わせたボタンスタイルを追加
    function addStyles() {
        if (document.getElementById('bro3-bulk-domestic-style')) return;
        const style = document.createElement('style');
        style.id = 'bro3-bulk-domestic-style';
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
            .bro3-bulk-opt {
                margin-top: 3px;
                font-size: 11px;
                color: #333;
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 3px;
            }
            .bro3-bulk-opt input {
                margin: 0;
                cursor: pointer;
            }
            .bro3-bulk-opt label {
                cursor: pointer;
                user-select: none;
            }
            .bro3-facility-domestic-box {
                text-align: center;
                margin: 10px auto 6px;
                padding: 6px 10px;
            }
            .bro3-domestic-title {
                font-size: 11px;
                color: #333;
                margin-bottom: 3px;
            }
        `;
        document.head.appendChild(style);
    }

    // 確認省略チェックボックス要素を生成（画面間でsessionStorageを共有）
    function createSkipConfirmOption(idSuffix) {
        const optRow = document.createElement('div');
        optRow.className = 'bro3-bulk-opt';

        const chk = document.createElement('input');
        chk.type = 'checkbox';
        chk.id = `bulk_skip_confirm_chk_${idSuffix}`;
        chk.checked = sessionStorage.getItem(SKIP_CONFIRM_KEY) === 'true';
        chk.addEventListener('change', () => {
            sessionStorage.setItem(SKIP_CONFIRM_KEY, chk.checked ? 'true' : 'false');
        });

        const lbl = document.createElement('label');
        lbl.htmlFor = chk.id;
        lbl.textContent = '確認を省略';

        optRow.appendChild(chk);
        optRow.appendChild(lbl);
        return { optRow, chk };
    }

    // =========================================================================
    // 1. 内政設定画面（/card/domestic_setting.php）：全拠点一括解除
    // =========================================================================
    function initDomesticSettingPage() {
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

        const titleDiv = document.createElement('div');
        titleDiv.className = 'bro3-domestic-title';
        titleDiv.textContent = '全拠点の内政官';

        const btnRow = document.createElement('div');
        btnRow.style.cssText = 'display: flex; justify-content: center; gap: 4px; flex-wrap: wrap;';

        const btnUnsetOnly = document.createElement('input');
        btnUnsetOnly.type = 'button';
        btnUnsetOnly.id = 'bulk_unset_only_btn';
        btnUnsetOnly.className = 'bro3-bulk-btn';
        btnUnsetOnly.value = '内政のみ解除';

        const btnDrop = document.createElement('input');
        btnDrop.type = 'button';
        btnDrop.id = 'bulk_drop_domestic_btn';
        btnDrop.className = 'bro3-bulk-btn';
        btnDrop.value = '解除 / 下げる';

        const { optRow, chk: chkSkipConfirm } = createSkipConfirmOption('all');

        const statusDiv = document.createElement('div');
        statusDiv.id = 'bulk_drop_domestic_status';
        statusDiv.style.cssText = 'color: #c00; font-size: 11px; font-weight: bold; margin-top: 2px;';

        btnRow.appendChild(btnUnsetOnly);
        btnRow.appendChild(btnDrop);
        wrapper.appendChild(titleDiv);
        wrapper.appendChild(btnRow);
        wrapper.appendChild(optRow);
        wrapper.appendChild(statusDiv);

        // テーブル内の空白セルを探す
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
            btnRow.style.justifyContent = 'flex-end';
            optRow.style.justifyContent = 'flex-end';
            wrapper.style.textAlign = 'right';
            wrapper.style.marginTop = '4px';
            targetTable.parentNode.insertBefore(wrapper, targetTable.nextSibling);
        }

        const allButtons = [btnUnsetOnly, btnDrop];
        btnUnsetOnly.addEventListener('click', () => startBulkUnset(allButtons, chkSkipConfirm, statusDiv, false));
        btnDrop.addEventListener('click', () => startBulkUnset(allButtons, chkSkipConfirm, statusDiv, true));
    }

    // =========================================================================
    // 2. 施設画面（/facility/facility.php）：現在拠点の内政官のみ解除
    // =========================================================================
    function initFacilityPage() {
        const mainArea = document.querySelector('#gray02Wrapper')
            || document.querySelector('#whiteWrapper')
            || document.querySelector('#contents')
            || document.body;
        if (!mainArea) return;

        addStyles();

        const wrapper = document.createElement('div');
        wrapper.id = 'current_village_domestic_wrap';
        wrapper.className = 'bro3-facility-domestic-box';

        const titleDiv = document.createElement('div');
        titleDiv.className = 'bro3-domestic-title';
        titleDiv.textContent = 'この拠点の内政官';

        const btnRow = document.createElement('div');
        btnRow.style.cssText = 'display: flex; justify-content: center; gap: 4px; flex-wrap: wrap;';

        const btnUnsetOnly = document.createElement('input');
        btnUnsetOnly.type = 'button';
        btnUnsetOnly.id = 'current_unset_only_btn';
        btnUnsetOnly.className = 'bro3-bulk-btn';
        btnUnsetOnly.value = '内政のみ解除';

        const btnDrop = document.createElement('input');
        btnDrop.type = 'button';
        btnDrop.id = 'current_drop_domestic_btn';
        btnDrop.className = 'bro3-bulk-btn';
        btnDrop.value = '解除 / 下げる';

        const { optRow, chk: chkSkipConfirm } = createSkipConfirmOption('current');

        const statusDiv = document.createElement('div');
        statusDiv.id = 'current_drop_domestic_status';
        statusDiv.style.cssText = 'color: #c00; font-size: 11px; font-weight: bold; margin-top: 2px;';

        btnRow.appendChild(btnUnsetOnly);
        btnRow.appendChild(btnDrop);
        wrapper.appendChild(titleDiv);
        wrapper.appendChild(btnRow);
        wrapper.appendChild(optRow);
        wrapper.appendChild(statusDiv);

        // メインエリア内の最下部にある「戻る」ボタン/リンクを探す
        const candidates = Array.from(mainArea.querySelectorAll('a, input[type="button"], input[type="submit"], button'));
        let backElement = null;

        for (let i = candidates.length - 1; i >= 0; i--) {
            const el = candidates[i];
            const text = (el.textContent || el.value || '').trim();
            const img = el.querySelector('img');
            const imgHint = img ? `${img.alt || ''} ${img.title || ''} ${img.src || ''}` : '';
            const href = el.getAttribute('href') || '';

            if (
                text.includes('戻る') ||
                imgHint.includes('戻る') ||
                imgHint.includes('back') ||
                href.includes('village.php')
            ) {
                backElement = el;
                break;
            }
        }

        if (backElement) {
            // 戻るボタンが単体のp/divで囲まれていればそのブロックの直前に配置
            const parent = backElement.parentElement;
            if (parent && parent !== mainArea && (parent.tagName === 'P' || parent.tagName === 'DIV') && parent.children.length <= 2) {
                parent.parentNode.insertBefore(wrapper, parent);
            } else {
                backElement.parentNode.insertBefore(wrapper, backElement);
            }
        } else {
            // 見つからない場合はメインエリア末尾に配置
            mainArea.appendChild(wrapper);
        }

        const allButtons = [btnUnsetOnly, btnDrop];
        btnUnsetOnly.addEventListener('click', () => startCurrentVillageUnset(allButtons, chkSkipConfirm, statusDiv, false));
        btnDrop.addEventListener('click', () => startCurrentVillageUnset(allButtons, chkSkipConfirm, statusDiv, true));
    }

    // =========================================================================
    // 共通通信・解除ロジック
    // =========================================================================

    // HTML文字列から内政中カードのID（mode=u_domestic）を抽出
    function extractDomesticCardId(html) {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const modes = doc.querySelectorAll("input[name='mode']");
        for (const modeInput of modes) {
            if (modeInput.value === 'u_domestic') {
                const parentForm = modeInput.closest('form') || modeInput.parentElement;
                const idInput = parentForm ? parentForm.querySelector("input[name='id']") : null;
                if (idInput) {
                    return idInput.value;
                }
            }
        }
        return null;
    }

    // 内政解除と（必要なら）デッキ解除を実行
    async function executeUnsetRequests(cardId, ssid, dropFromDeck) {
        const domesticUnsetUrl = `${BASE_URL}/card/domestic_setting.php?mode=u_domestic&id=${encodeURIComponent(cardId)}`;
        await fetch(domesticUnsetUrl, { credentials: 'same-origin' });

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

    // 指定した1拠点分の解除処理（全拠点一括用）
    async function unsetSingleVillage(villageId, ssid, dropFromDeck) {
        const changeUrl = `${BASE_URL}/village_change.php?village_id=${villageId}&from=menu&page=${encodeURIComponent(BASE_URL + '/card/domestic_setting.php?village_id=' + villageId)}`;
        const res1 = await fetch(changeUrl, { credentials: 'same-origin' });
        const html1 = await res1.text();

        const cardId = extractDomesticCardId(html1);
        if (!cardId) {
            return { ok: false, reason: '内政カードID取得失敗' };
        }

        await sleep(INTERVAL_MS);
        await executeUnsetRequests(cardId, ssid, dropFromDeck);
        return { ok: true };
    }

    // 全拠点一括実行
    async function startBulkUnset(buttons, chkSkipConfirm, statusDiv, dropFromDeck) {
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
            if (chkSkipConfirm.checked) {
                statusDiv.textContent = '対象なし';
                setTimeout(() => { statusDiv.textContent = ''; }, 2000);
            } else {
                alert('現在、内政セット済みの武将はいません。');
                statusDiv.textContent = '';
            }
            buttons.forEach(b => b.disabled = false);
            return;
        }

        if (!chkSkipConfirm.checked) {
            const actionText = dropFromDeck
                ? '一括で解除し、ファイルに下げますか？'
                : '一括で解除しますか？（武将はデッキに残ります）';

            if (!confirm(`全 ${villageIds.length} 拠点の内政官を${actionText}`)) {
                buttons.forEach(b => b.disabled = false);
                statusDiv.textContent = '';
                return;
            }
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

    // 現在拠点のみの解除実行（施設画面用）
    async function startCurrentVillageUnset(buttons, chkSkipConfirm, statusDiv, dropFromDeck) {
        buttons.forEach(b => b.disabled = true);
        statusDiv.textContent = '内政官を確認中...';

        let cardId = null;
        try {
            const res = await fetch(`${BASE_URL}/card/domestic_setting.php`, { credentials: 'same-origin' });
            const html = await res.text();
            cardId = extractDomesticCardId(html);
        } catch (e) {
            console.error('内政情報の取得に失敗:', e);
            alert('内政情報の取得に失敗しました。');
            buttons.forEach(b => b.disabled = false);
            statusDiv.textContent = '';
            return;
        }

        if (!cardId) {
            if (chkSkipConfirm.checked) {
                statusDiv.textContent = 'この拠点に内政官なし';
                setTimeout(() => { statusDiv.textContent = ''; }, 2000);
            } else {
                alert('この拠点に内政セット済みの武将はいません。');
                statusDiv.textContent = '';
            }
            buttons.forEach(b => b.disabled = false);
            return;
        }

        if (!chkSkipConfirm.checked) {
            const actionText = dropFromDeck
                ? '解除し、ファイルに下げますか？'
                : '解除しますか？（武将はデッキに残ります）';

            if (!confirm(`この拠点の内政官を${actionText}`)) {
                buttons.forEach(b => b.disabled = false);
                statusDiv.textContent = '';
                return;
            }
        }

        statusDiv.textContent = '解除処理中...';
        try {
            await executeUnsetRequests(cardId, getSessionId(), dropFromDeck);
            statusDiv.textContent = '完了 更新中...';
            setTimeout(() => {
                location.reload();
            }, 400);
        } catch (e) {
            console.error('現在拠点の内政解除中にエラー:', e);
            alert('解除処理中にエラーが発生しました。');
            buttons.forEach(b => b.disabled = false);
            statusDiv.textContent = '';
        }
    }

    // ページ判定して初期化
    if (location.pathname.includes('/card/domestic_setting.php')) {
        initDomesticSettingPage();
    } else if (location.pathname.includes('/facility/facility.php')) {
        initFacilityPage();
    }
})();
