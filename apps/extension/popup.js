/*
[INPUT]  : User interaction, Runtime Message
[OUTPUT] : Popup UI Status Update
[POS]    : Browser Extension UI Logic
[DECISION]: Simple vanilla JS to check connection status and display to user.
*/
function updateUI(status, error) {
    const el = document.getElementById('status');
    const errEl = document.getElementById('error-msg');

    if (status === 'connected') {
        el.className = 'status success';
        el.innerText = 'Connected ●';
        errEl.innerText = '';
    } else if (status === 'error') {
        el.className = 'status error';
        el.innerText = 'Disconnected';
        errEl.innerText = error || 'Unknown error';
    } else {
        el.className = 'status';
        el.innerText = 'Connecting...';
    }
}

// 1. Ask for immediate status on load
chrome.runtime.sendMessage({ cmd: 'getStatus' }, (response) => {
    if (response) {
        updateUI(response.status, response.error);
    }
});

// 2. Listen for updates
chrome.runtime.onMessage.addListener((msg) => {
    if (msg.status) {
        updateUI(msg.status, msg.error);
    }
});
