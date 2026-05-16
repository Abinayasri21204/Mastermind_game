const settings = JSON.parse(sessionStorage.getItem('mastermindSettings')) || {
    mode: 'computer',
    digitCount: 4,
    symbolSet: 'numbers'
};

const pool = settings.symbolSet === 'alphabets'
    ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')
    : '0123456789'.split('');

const dom = {
    settingsSummary: document.getElementById('settingsSummary'),
    globalMessage: document.getElementById('globalMessage'),
    multiplayerSetup: document.getElementById('multiplayerSetup'),
    setupHeading: document.getElementById('setupHeading'),
    setupInstruction: document.getElementById('setupInstruction'),
    multiplayerSecretBoxes: document.getElementById('multiplayerSecretBoxes'),
    saveMultiplayerSecret: document.getElementById('saveMultiplayerSecret'),
    clearMultiplayerSecret: document.getElementById('clearMultiplayerSecret'),
    multiplayerSetupMessage: document.getElementById('multiplayerSetupMessage'),
    playerPanelLabel: document.getElementById('playerPanelLabel'),
    playerHeading: document.getElementById('playerHeading'),
    playerInstruction: document.getElementById('playerInstruction'),
    turnBadge: document.getElementById('turnBadge'),
    playerBoxes: document.getElementById('playerBoxes'),
    submitPlayerGuess: document.getElementById('submitPlayerGuess'),
    clearPlayerGuess: document.getElementById('clearPlayerGuess'),
    playerResult: document.getElementById('playerResult'),
    aiPanel: document.getElementById('aiPanel'),
    aiHeading: document.getElementById('aiHeading'),
    aiInstruction: document.getElementById('aiInstruction'),
    aiStatusTag: document.getElementById('aiStatusTag'),
    aiBoxes: document.getElementById('aiBoxes'),
    aiGuessBtn: document.getElementById('aiGuessBtn'),
    markSelectedYes: document.getElementById('markSelectedYes'),
    markSelectedNo: document.getElementById('markSelectedNo'),
    clearSelection: document.getElementById('clearSelection'),
    aiResult: document.getElementById('aiResult'),
    winnerOverlay: document.getElementById('winnerOverlay'),
    winnerTitle: document.getElementById('winnerTitle'),
    winnerText: document.getElementById('winnerText')
};

const state = {
    computerSecret: [],
    playerSecret: [],
    multiplayerSecret: [],
    aiGuess: [],
    aiLocked: new Array(settings.digitCount).fill(false),
    aiRejectedPerIndex: Array.from({ length: settings.digitCount }, () => new Set()),
    aiSelectedIndexes: new Set(),
    multiplayerReady: false,
    gameOver: false
};

function shuffle(array) {
    const copy = [...array];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

function randomUniqueCode() {
    return shuffle(pool).slice(0, settings.digitCount);
}

function createInputBoxes(container, count, options = {}) {
    container.innerHTML = '';
    const boxes = [];

    for (let i = 0; i < count; i++) {
        const input = document.createElement('input');
        input.type = 'text';
        input.maxLength = 1;
        input.className = 'box';
        input.autocomplete = 'off';
        input.spellcheck = false;

        if (options.readonly) {
            input.readOnly = true;
            input.classList.add('readonly-box');
        }

        input.addEventListener('input', () => {
            input.value = sanitizeChar(input.value);
            if (input.value && i < count - 1 && !options.readonly) {
                boxes[i + 1].focus();
            }
        });

        input.addEventListener('keydown', (event) => {
            if (event.key === 'Backspace' && !input.value && i > 0 && !options.readonly) {
                boxes[i - 1].focus();
            }
        });

        if (options.clickable) {
            input.addEventListener('click', () => options.onClick(i));
        }

        container.appendChild(input);
        boxes.push(input);
    }

    return boxes;
}

function sanitizeChar(value) {
    if (!value) return '';
    const char = value.slice(-1).toUpperCase();
    return pool.includes(char) ? char : '';
}

function getValues(boxes) {
    return boxes.map((box) => box.value.trim().toUpperCase());
}

function setValues(boxes, values) {
    boxes.forEach((box, index) => {
        box.value = values[index] || '';
    });
}

function clearValues(boxes) {
    boxes.forEach((box) => {
        box.value = '';
        box.classList.remove('green', 'yellow', 'selected', 'rejected');
    });
}

function validateCode(values) {
    if (values.some((value) => !value)) {
        return { ok: false, message: 'Please fill every box.' };
    }

    if (new Set(values).size !== values.length) {
        return { ok: false, message: 'Characters must be unique. Repeated values are not allowed.' };
    }

    if (!values.every((value) => pool.includes(value))) {
        return { ok: false, message: 'Use only the selected character type.' };
    }

    return { ok: true };
}

function evaluateGuess(secret, guess) {
    const result = guess.map(() => '');
    const unmatchedSecret = [];
    const unmatchedGuessIndexes = [];

    for (let i = 0; i < guess.length; i++) {
        if (guess[i] === secret[i]) {
            result[i] = 'green';
        } else {
            unmatchedSecret.push(secret[i]);
            unmatchedGuessIndexes.push(i);
        }
    }

    unmatchedGuessIndexes.forEach((index) => {
        const value = guess[index];
        const found = unmatchedSecret.indexOf(value);
        if (found !== -1) {
            result[index] = 'yellow';
            unmatchedSecret.splice(found, 1);
        }
    });

    return result;
}

function paintGuessResult(boxes, result) {
    boxes.forEach((box, index) => {
        box.classList.remove('green', 'yellow');
        if (result[index]) {
            box.classList.add(result[index]);
        }
    });
}

function allGreen(result) {
    return result.every((item) => item === 'green');
}

function showWinner(title, message) {
    state.gameOver = true;
    dom.winnerTitle.textContent = title;
    dom.winnerText.textContent = message;
    dom.winnerOverlay.classList.remove('hidden');
}

function updateSummary() {
    const modeLabel = settings.mode === 'multiplayer' ? 'Multiplayer' : 'Computer';
    const typeLabel = settings.symbolSet === 'alphabets' ? 'Alphabets' : 'Numbers';
    dom.settingsSummary.textContent = `${modeLabel} · ${typeLabel} · ${settings.digitCount} chars`;
}

function resetAiState() {
    state.aiGuess = [];
    state.aiLocked = new Array(settings.digitCount).fill(false);
    state.aiRejectedPerIndex = Array.from({ length: settings.digitCount }, () => new Set());
    state.aiSelectedIndexes = new Set();
    clearValues(aiBoxes);
    dom.aiStatusTag.textContent = 'Awaiting guess';
    dom.aiResult.textContent = 'The computer has not guessed yet.';
}

function initComputerMode() {
    dom.multiplayerSetup.classList.add('hidden');
    dom.aiPanel.classList.remove('hidden');

    dom.playerPanelLabel.textContent = 'Your turn';
    dom.playerHeading.textContent = 'Guess the computer code';
    dom.playerInstruction.textContent = 'Enter your guess. Green means right character in the right place. Yellow means the character exists but is in the wrong place.';
    dom.turnBadge.textContent = 'Player guessing';

    dom.aiHeading.textContent = 'Computer guesses your code';
    dom.aiInstruction.textContent = 'When the computer shows a guess, click every correct position. Select one or many boxes, then click Yes or No.';
    dom.globalMessage.textContent = 'Computer mode is ready. Try guessing the computer code, and also see whether the computer can crack yours.';

    state.computerSecret = randomUniqueCode();
    state.playerSecret = randomUniqueCode();
    resetAiState();
}

function initMultiplayerMode() {
    dom.multiplayerSetup.classList.remove('hidden');
    dom.aiPanel.classList.add('hidden');

    dom.playerPanelLabel.textContent = 'Multiplayer turn';
    dom.playerHeading.textContent = 'Player 2 guesses Player 1’s code';
    dom.playerInstruction.textContent = 'Player 1 should first enter a secret code. Then Player 2 can use this area to guess it.';
    dom.turnBadge.textContent = 'Setup required';
    dom.playerResult.textContent = 'No multiplayer guesses yet.';
    dom.globalMessage.textContent = 'Player 1 enters a secret code first. Then pass the device to Player 2.';
    dom.setupHeading.textContent = 'Player 1 enters a secret code';
    dom.setupInstruction.textContent = 'Enter a unique code using the selected character set. Repeated values are not allowed.';
    dom.multiplayerSetupMessage.textContent = 'Waiting for Player 1 to enter a valid secret code.';
    clearValues(secretBoxes);
    clearValues(playerBoxes);
}

function beginMultiplayerGuessing() {
    state.multiplayerReady = true;
    dom.multiplayerSetup.classList.add('hidden');
    dom.turnBadge.textContent = 'Player 2 turn';
    dom.playerHeading.textContent = 'Player 2 guesses Player 1’s code';
    dom.playerInstruction.textContent = 'Enter a unique guess. Green means right value in the right place. Yellow means correct value in the wrong place.';
    dom.playerResult.textContent = 'Player 2 has not guessed yet.';
    dom.globalMessage.textContent = 'Player 2, guess the secret code set by Player 1.';
    clearValues(playerBoxes);
}

function generateAiGuess() {
    const guess = new Array(settings.digitCount).fill('');
    const used = new Set();

    for (let i = 0; i < settings.digitCount; i++) {
        if (state.aiLocked[i]) {
            guess[i] = state.aiGuess[i];
            used.add(guess[i]);
        }
    }

    for (let i = 0; i < settings.digitCount; i++) {
        if (state.aiLocked[i]) continue;

        const forbidden = new Set([...state.aiRejectedPerIndex[i], ...used]);
        const choices = pool.filter((char) => !forbidden.has(char));

        if (choices.length > 0) {
            guess[i] = choices[Math.floor(Math.random() * choices.length)];
        } else {
            const fallback = pool.filter((char) => !used.has(char));
            guess[i] = fallback[Math.floor(Math.random() * fallback.length)];
        }

        used.add(guess[i]);
    }

    state.aiGuess = guess;
    setValues(aiBoxes, guess);

    aiBoxes.forEach((box, index) => {
        box.classList.remove('selected', 'rejected', 'green');
        if (state.aiLocked[index]) {
            box.classList.add('green');
        }
    });

    state.aiSelectedIndexes.clear();
    dom.aiStatusTag.textContent = 'Guess ready';
    dom.aiResult.textContent = `Computer guess: ${guess.join(' ')}. Select the correct positions and click Yes or No.`;
}

function toggleAiSelection(index) {
    if (state.gameOver || !state.aiGuess.length || state.aiLocked[index]) return;

    if (state.aiSelectedIndexes.has(index)) {
        state.aiSelectedIndexes.delete(index);
        aiBoxes[index].classList.remove('selected');
    } else {
        state.aiSelectedIndexes.add(index);
        aiBoxes[index].classList.add('selected');
    }
}

function markSelected(correct) {
    if (state.gameOver || !state.aiGuess.length || !state.aiSelectedIndexes.size) {
        dom.aiResult.textContent = 'Select one or more positions from the AI guess first.';
        return;
    }

    [...state.aiSelectedIndexes].forEach((index) => {
        const value = state.aiGuess[index];
        aiBoxes[index].classList.remove('selected', 'rejected');

        if (correct) {
            state.aiLocked[index] = true;
            aiBoxes[index].classList.add('green');
        } else {
            state.aiRejectedPerIndex[index].add(value);
            aiBoxes[index].classList.add('rejected');
        }
    });

    state.aiSelectedIndexes.clear();

    if (state.aiLocked.every(Boolean)) {
        dom.aiStatusTag.textContent = 'Computer won';
        dom.aiResult.textContent = 'The computer cracked your entire code.';
        showWinner('Computer wins', 'The computer guessed every position correctly.');
        return;
    }

    dom.aiStatusTag.textContent = 'Feedback saved';
    dom.aiResult.textContent = 'Saved. Let the AI guess again for the remaining positions.';
}

function clearAiSelection() {
    state.aiSelectedIndexes.clear();
    aiBoxes.forEach((box, index) => {
        if (!state.aiLocked[index]) {
            box.classList.remove('selected');
        }
    });
}

function handlePlayerGuess() {
    if (state.gameOver) return;

    const guess = getValues(playerBoxes);
    const validation = validateCode(guess);

    if (!validation.ok) {
        dom.playerResult.textContent = validation.message;
        return;
    }

    if (settings.mode === 'computer') {
        const result = evaluateGuess(state.computerSecret, guess);
        paintGuessResult(playerBoxes, result);

        if (allGreen(result)) {
            dom.playerResult.textContent = 'Perfect guess. You cracked the computer code.';
            showWinner('You win', 'You cracked the computer code before it cracked yours.');
        } else {
            dom.playerResult.textContent = 'Guess checked. Green is exact, yellow means correct value in the wrong place.';
        }
        return;
    }

    if (!state.multiplayerReady) {
        dom.playerResult.textContent = 'Player 1 must save a secret code before Player 2 can guess.';
        return;
    }

    const result = evaluateGuess(state.multiplayerSecret, guess);
    paintGuessResult(playerBoxes, result);

    if (allGreen(result)) {
        dom.playerResult.textContent = 'Player 2 cracked Player 1’s code.';
        showWinner('Player 2 wins', 'Player 2 guessed Player 1’s secret code correctly.');
    } else {
        dom.playerResult.textContent = 'Guess checked. Green is exact, yellow means correct value in the wrong place.';
    }
}

function saveMultiplayerSecretHandler() {
    const values = getValues(secretBoxes);
    const validation = validateCode(values);

    if (!validation.ok) {
        dom.multiplayerSetupMessage.textContent = validation.message;
        return;
    }

    state.multiplayerSecret = [...values];
    dom.multiplayerSetupMessage.textContent = 'Secret saved. Pass the device to Player 2.';
    beginMultiplayerGuessing();
}

updateSummary();

const playerBoxes = createInputBoxes(dom.playerBoxes, settings.digitCount);
const secretBoxes = createInputBoxes(dom.multiplayerSecretBoxes, settings.digitCount);
const aiBoxes = createInputBoxes(dom.aiBoxes, settings.digitCount, {
    readonly: true,
    clickable: true,
    onClick: toggleAiSelection
});

if (settings.mode === 'computer') {
    initComputerMode();
} else {
    initMultiplayerMode();
}

dom.submitPlayerGuess.addEventListener('click', handlePlayerGuess);

dom.clearPlayerGuess.addEventListener('click', () => {
    clearValues(playerBoxes);
    dom.playerResult.textContent = 'Guess boxes cleared.';
});

dom.aiGuessBtn.addEventListener('click', () => {
    if (state.gameOver || settings.mode !== 'computer') return;
    generateAiGuess();
});

dom.markSelectedYes.addEventListener('click', () => markSelected(true));
dom.markSelectedNo.addEventListener('click', () => markSelected(false));

dom.clearSelection.addEventListener('click', () => {
    clearAiSelection();
    dom.aiResult.textContent = 'Selection cleared.';
});

dom.saveMultiplayerSecret.addEventListener('click', saveMultiplayerSecretHandler);

dom.clearMultiplayerSecret.addEventListener('click', () => {
    clearValues(secretBoxes);
    dom.multiplayerSetupMessage.textContent = 'Secret input cleared.';
});