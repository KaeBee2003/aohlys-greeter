
/* ========================================
   CLOCK
======================================== */

function updateClock() {
    const now = new Date();

    document.getElementById("time").textContent =
        now.toLocaleTimeString("en-GB", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: false
        });

    document.getElementById("date").textContent =
        now.toLocaleDateString("en-GB", {
            weekday: "long",
            day: "2-digit",
            month: "long"
        }).toUpperCase();
}

updateClock();
setInterval(updateClock, 1000);


/* ========================================
   ELEMENTS
======================================== */

const password = document.getElementById("password");
const passwordDisplay = document.getElementById("password-display");
const loginForm = document.getElementById("login-form");
const loginButton = document.getElementById("login-button");
const authMessage = document.getElementById("auth-message");

let authenticationInProgress = false;
let selectedSession = null;


/* ========================================
   PASSWORD DISPLAY
======================================== */

password.addEventListener("input", () => {
    passwordDisplay
        .querySelectorAll(".password-square")
        .forEach(element => element.remove());

    for (let i = 0; i < password.value.length; i++) {
        const square = document.createElement("span");
        square.className = "password-square";
        passwordDisplay.insertBefore(square, password);
    }
});


/* ========================================
   AUTHENTICATION UI
======================================== */

function showStatus(message, type = "info") {
    authMessage.textContent = message;
    authMessage.className = message ? `auth-${type}` : "";
}

function clearPassword() {
    password.value = "";

    passwordDisplay
        .querySelectorAll(".password-square")
        .forEach(element => element.remove());
}

function setLoginEnabled(enabled) {
    password.disabled = !enabled;
    loginButton.disabled = !enabled;
}

function beginAuthentication() {
    if (!window.lightdm) {
        showStatus("LightDM API unavailable", "error");
        return;
    }

    authenticationInProgress = true;
    showStatus("");
    clearPassword();
    setLoginEnabled(true);

    window.lightdm.authenticate("kb");
}


/* ========================================
   LIGHTDM CALLBACKS
======================================== */

function showPrompt(text, type) {
    // LightDM prompt type: 0 = text, 1 = password
    password.type = type === 0 ? "text" : "password";
    password.placeholder = text || "Enter password";

    password.focus();
}

function showMessage(text, type) {
    if (!text) return;

    showStatus(text, type === "error" ? "error" : "info");
}

function authenticationComplete() {
    authenticationInProgress = false;

    if (window.lightdm.is_authenticated) {
        showStatus("Welcome back", "info");
        setLoginEnabled(false);

        const session =
            selectedSession || window.lightdm.default_session;

        if (session) {
            window.lightdm.start_session(session);
        } else {
            showStatus("No session available", "error");
        }

        return;
    }

    showStatus("Incorrect password. Try again.", "error");
    clearPassword();

    setTimeout(() => {
        beginAuthentication();
    }, 1500);
}


/* ========================================
   LOGIN FORM
======================================== */

loginForm.addEventListener("submit", event => {
    event.preventDefault();

    if (!window.lightdm || !authenticationInProgress) {
        return;
    }

    if (!password.value) {
        showStatus("Enter your password", "error");
        password.focus();
        return;
    }

    authenticationInProgress = false;
    setLoginEnabled(false);
    showStatus("Authenticating...", "info");

    window.lightdm.respond(password.value);
});


/* ========================================
   DROPDOWN MENUS
======================================== */

const menus = {
    session: document.getElementById("session-menu"),
    power: document.getElementById("power-menu")
};

const menuButtons = {
    session: document.getElementById("session-button"),
    power: document.getElementById("power-button")
};

function closeMenus() {
    Object.values(menus).forEach(menu => {
        menu.classList.remove("visible");
    });
}

function toggleMenu(name) {
    const wasVisible = menus[name].classList.contains("visible");

    closeMenus();

    if (!wasVisible) {
        menus[name].classList.add("visible");
    }
}

Object.entries(menuButtons).forEach(([name, button]) => {
    button.addEventListener("click", event => {
        event.stopPropagation();
        toggleMenu(name);
    });
});

document.addEventListener("click", event => {
    if (!event.target.closest(".nav-item")) {
        closeMenus();
    }
});


/* ========================================
   SESSION SELECTION
======================================== */

function populateSessions() {
    const menu = menus.session;
    menu.replaceChildren();

    const sessions = window.lightdm.sessions || [];

    if (sessions.length === 0) {
        const item = document.createElement("span");
        item.textContent = "No sessions available";
        menu.appendChild(item);
        return;
    }

    sessions.forEach(session => {
        const button = document.createElement("button");

        button.type = "button";
        button.textContent = session.name || session.key || "Session";

        if (session === window.lightdm.default_session) {
            button.classList.add("selected");
        }

        button.addEventListener("click", () => {
            selectedSession = session;
            closeMenus();

            menu.querySelectorAll("button").forEach(item => {
                item.classList.remove("selected");
            });

            button.classList.add("selected");
        });

        menu.appendChild(button);
    });
}


/* ========================================
   POWER ACTIONS + CONFIRMATION
======================================== */

const powerConfirmation = document.getElementById("power-confirmation");
const powerConfirmationTitle = document.getElementById("power-confirmation-title");
const powerConfirmationMessage = document.getElementById("power-confirmation-message");
const powerCancelButton = document.getElementById("power-cancel-button");
const powerConfirmButton = document.getElementById("power-confirm-button");

let pendingPowerAction = null;

function openPowerConfirmation(action) {
    closeMenus();

    if (!window.lightdm) {
        showStatus("LightDM API unavailable", "error");
        return;
    }

    const isRestart = action === "restart";
    const isAvailable = isRestart
        ? window.lightdm.can_restart
        : window.lightdm.can_shutdown;

    if (!isAvailable) {
        showStatus(isRestart ? "Restart is unavailable" : "Shutdown is unavailable", "error");
        return;
    }

    pendingPowerAction = action;
    powerConfirmationTitle.textContent = isRestart
        ? "CONFIRM RESTART"
        : "CONFIRM SHUTDOWN";
    powerConfirmationMessage.textContent = isRestart
        ? "Are you sure you want to restart this system?"
        : "Are you sure you want to shut down this system?";

    powerConfirmation.hidden = false;
    powerConfirmation.setAttribute("aria-hidden", "false");
    powerCancelButton.focus();
}

function closePowerConfirmation() {
    powerConfirmation.hidden = true;
    powerConfirmation.setAttribute("aria-hidden", "true");
    pendingPowerAction = null;
}

function confirmPowerAction() {
    if (!pendingPowerAction || !window.lightdm) return;

    const action = pendingPowerAction;
    closePowerConfirmation();

    if (action === "restart" && window.lightdm.can_restart) {
        window.lightdm.restart();
    } else if (action === "shutdown" && window.lightdm.can_shutdown) {
        window.lightdm.shutdown();
    } else {
        showStatus("This power action is no longer available", "error");
    }
}

document.getElementById("restart-button").addEventListener("click", () => {
    openPowerConfirmation("restart");
});

document.getElementById("shutdown-button").addEventListener("click", () => {
    openPowerConfirmation("shutdown");
});

powerCancelButton.addEventListener("click", closePowerConfirmation);
powerConfirmButton.addEventListener("click", confirmPowerAction);

powerConfirmation.addEventListener("click", event => {
    if (event.target === powerConfirmation) {
        closePowerConfirmation();
    }
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !powerConfirmation.hidden) {
        closePowerConfirmation();
    }
});


/* ========================================
   GREETER INITIALISATION
======================================== */

window.addEventListener("GreeterReady", () => {
    if (!window.lightdm) {
        showStatus("Unable to connect to LightDM", "error");
        return;
    }

    window.lightdm.show_prompt.connect(showPrompt);
    window.lightdm.show_message.connect(showMessage);
    window.lightdm.authentication_complete.connect(authenticationComplete);

    populateSessions();
    beginAuthentication();
});

