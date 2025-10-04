// MAIN VARIABLE INITIALIZATION
// API Service for YouTube Discord Presence
const API_URL = 'http://localhost:3000'; // Replace with your API URL
const API_KEY = 'WawaDeAwaTGGFBYGYUGBUHFTHGUTUGTUGRITGHDKGHHIG'; // Replace with your API key if needed














const LOGGING = true;

const NORMAL_MESSAGE_DELAY = 1000;
const LIVESTREAM_TIME_ID = -1;
const UPDATE_PRESENCE_MESSAGE = "UPDATE_PRESENCE_DATA";

let currentMessage = new Object();
let previousMessage = new Object();
let lastUpdated = 9007199254740991;
let isIdle = true;

let settings = {
    enabled: true,
    enableOnStartup: true,
    tabEnabledList: new Object(),

    enableExclusions: false,
    videoExclusionsList: new Array(),
    keywordExclusionsList: new Array(),

    enableInclusions: false,
    videoInclusionsList: new Array(),
    keywordInclusionsList: new Array(),

    enableYouTube: true,
    enableYouTubeMusic: true,
    enableVideoButton: true,
    enableChannelButton: true,
    enablePlayingIcon: true,
    addByAuthor: true,
    useAlbumThumbnail: true,
    useThumbnailIcon: false
}

// MUST RUN EVERY TIME BACKGROUND.JS STARTS - INITIALIZES KEYS JUST IN CASE THEY WEREN'T INITIALIZED BEFORE
for (const key of Object.keys(settings)) {
    chrome.storage.sync.get(key, function (result) {
        if (result[key] == undefined) {
            saveStorageKey(key, settings[key]);
        }
        else {
            settings[key] = result[key];
        }
    });
}

// API HANDLER

async function sendToAPI(presenceData) {
    try {
        const response = await fetch(API_URL+'/presence', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${API_KEY}`
            },
            body: JSON.stringify(presenceData)
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        return await response.json();
    } catch (error) {
        console.error('Error sending data to API:', error);
        throw error;
    }
}

// PING API every minute
function pingApi() {
  try {
    const baseUrl = API_URL+'/ping'
    fetch(baseUrl)
      .then(response => {
        if (LOGGING) {
          if (response.ok) {
            console.log('Ping successful');
          } else {
            console.log('Ping failed with status:', response.status);
          }
        }
      })
      .catch(error => {
        if (LOGGING) {
          console.error('Ping failed:', error);
        }
      });
  } catch (error) {
    if (LOGGING) {
      console.error('Invalid API_URL for ping:', API_URL);
    }
  }
}

setInterval(pingApi, 60000);


// STORAGE SAVING HANDLER

function saveStorageKey(key, value) {
    let saveObject = new Object();
    saveObject[key] = value;
    chrome.storage.sync.set(saveObject);
}

// PARSE YOUTUBE URLS (https://stackoverflow.com/questions/3452546/how-do-i-get-the-youtube-video-id-from-a-url)

function getVideoId(url) {
    let regExp = /^.*((youtu.be\/)|(v\/)|(\/u\/\w\/)|(embed\/)|(watch\?))\??v?=?([^#&?]*).*/;
    let match = url.match(regExp);
    return (match && match[7].length == 11) ? match[7] : null;
}

// CHECK WHETHER OR NOT VIDEO/CHANNEL TITLE OR VIDEO ID IS EXCLUDED

function isExcluded(title, author, videoUrl) {
    if (settings.enableExclusions == false) {
        return false;
    }
    for (let i = 0; i < settings.videoExclusionsList.length; ++i) {
        let excludedVideoId = getVideoId(settings.videoExclusionsList[i]);
        if (excludedVideoId && getVideoId(videoUrl) == excludedVideoId) {
            return true;
        }
        if (title == settings.videoExclusionsList[i] || author == settings.videoExclusionsList[i]) {
            return true;
        }
    }
    for (let i = 0; i < settings.keywordExclusionsList.length; ++i) {
        let keyword = settings.keywordExclusionsList[i].toLowerCase();
        if (title.toLowerCase().includes(keyword) || author.toLowerCase().includes(keyword)) {
            return true;
        }
    }
    return false;
}

// CHECK WHETHER OR NOT VIDEO/CHANNEL TITLE OR VIDEO ID IS INCLUDED

function isIncluded(title, author, videoId) {
    if (settings.enableInclusions == false) {
        return true;
    }
    for (let i = 0; i < settings.videoInclusionsList.length; ++i) {
        let includedVideoId = getVideoId(settings.videoInclusionsList[i]);
        if (includedVideoId && videoId == includedVideoId) {
            return true;
        }
        if (title == settings.videoInclusionsList[i] || author == settings.videoInclusionsList[i]) {
            return true;
        }
    }
    for (let i = 0; i < settings.keywordInclusionsList.length; ++i) {
        let keyword = settings.keywordInclusionsList[i].toLowerCase();
        if (title.toLowerCase().includes(keyword) || author.toLowerCase().includes(keyword)) {
            return true;
        }
    }
    return false;
}

// STORAGE INITIALIZER WHEN CHROME IS OPENED

chrome.runtime.onStartup.addListener(function () {
    chrome.storage.sync.get("enableOnStartup", function (result) {
        saveStorageKey("enableOnStartup", result.enableOnStartup == undefined || result.enableOnStartup == true);
        saveStorageKey("enabled", result.enableOnStartup == undefined || result.enableOnStartup == true);
        settings.enabled = (result.enableOnStartup == undefined || result.enableOnStartup == true);
    });
    saveStorageKey("tabEnabledList", new Object());
    settings.tabEnabledList = new Object();
});

// REMOVE ENABLEONTHISTAB WHEN TAB IS CLOSED

chrome.tabs.onRemoved.addListener(function (tab) {
    chrome.storage.sync.get("tabEnabledList", function (result) {
        let newTabEnabledList = result.tabEnabledList;
        if (tab in newTabEnabledList) {
            delete newTabEnabledList[tab];
        }
        saveStorageKey("tabEnabledList", newTabEnabledList);
    });
});

// DETECT CHANGE IN ENABLED SETTING

chrome.storage.onChanged.addListener(function (changes, namespace) {
    for (let [key, { oldValue, newValue }] of Object.entries(changes)) {
        if (LOGGING) {
            console.log("the key {", key, "} has been changed from", oldValue, "to", newValue)
        }
        settings[key] = newValue;
    }
});

// LISTENER FOR DATA FROM CONTENT_LOADER.JS
// SELECTION ON WHICH TAB TO DISPLAY IS BASED ON WHICH ONE IS LOADED FIRST BY SETTING CURRENTMESSAGE.SCRIPTID TO NULL

function isApplicationTypeEnabled(applicationType) {
    if (applicationType == "youtube") {
        return settings.enableYouTube;
    }
    else {
        return settings.enableYouTubeMusic;
    }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.messageType == UPDATE_PRESENCE_MESSAGE && (sender.tab.id == currentMessage.scriptId || currentMessage.scriptId == null) && !isExcluded(message.title, message.author, message.videoId) && isIncluded(message.title, message.author, message.videoId) && isApplicationTypeEnabled(message.applicationType)) {
        if (!(sender.tab.id in settings.tabEnabledList)) {
            settings.tabEnabledList[sender.tab.id] = true;
        }
        if (settings.tabEnabledList[sender.tab.id]) {
            currentMessage.scriptId = sender.tab.id;
            currentMessage.title = message.title;
            currentMessage.author = message.author;
            currentMessage.timeLeft = message.timeLeft;
            currentMessage.duration = message.duration;
            currentMessage.videoId = message.videoId;
            currentMessage.videoUrl = "https://youtube.com/watch?v=" + message.videoId;
            currentMessage.channelUrl = message.channelUrl;
            currentMessage.applicationType = message.applicationType;
            currentMessage.thumbnailUrl = message.thumbnailUrl;
            lastUpdated = new Date().getTime();
            sendResponse(null);
        }
    }
    return true;
});

// API MESSAGING HANDLER

const IDLE_DATA_OBJECT = {
    details: "Idle",
};

function idleCallback() {
    if (LOGGING) console.log("Idle data sent");
    sendToAPI(IDLE_DATA_OBJECT);

    currentMessage.scriptId = null;
    previousMessage = {};
    isIdle = true;
}

function generatePresenceData() {
    let stateData = "";
    if (currentMessage.timeLeft != LIVESTREAM_TIME_ID) {
        stateData = settings.addByAuthor ? `by ${currentMessage.author}` : currentMessage.author;
    }
    else {
        stateData = settings.addByAuthor ? `[LIVE] on ${currentMessage.author}` : currentMessage.author;
    }

    let assetsData = {
        large_image: "youtube3",
        large_text: currentMessage.title.substring(0, 128)
    };
    if (currentMessage.applicationType == "youtubeMusic") {
        if (currentMessage.thumbnailUrl.startsWith("https://lh3.googleusercontent.com/") && settings.useAlbumThumbnail) {
            assetsData.large_image = currentMessage.thumbnailUrl;
        }
        else if (settings.useThumbnailIcon && !currentMessage.thumbnailUrl.startsWith("https://lh3.googleusercontent.com/")) {
            assetsData.large_image = currentMessage.thumbnailUrl;
        }
        else {
            assetsData.large_image = "youtube-music";
        }
    }
    else {
        if (settings.useThumbnailIcon) {
            assetsData.large_image = currentMessage.thumbnailUrl;
        }
        else if (currentMessage.timeLeft == LIVESTREAM_TIME_ID) {
            assetsData.large_image = "youtubelive1";
        }
    }

    if (settings.enablePlayingIcon) {
        assetsData.small_image = "playing";
        assetsData.small_text = "wawa";
    }

    let timeStampsData = {};
    if (currentMessage.timeLeft != LIVESTREAM_TIME_ID) {
        timeStampsData.start = Date.now() - ((currentMessage.duration - currentMessage.timeLeft) * 1000);
    }
    else {
        timeStampsData.start = Date.now();
    }

    let buttonsData = [];
    if (settings.enableVideoButton && currentMessage.videoUrl) {
        if (currentMessage.applicationType == "youtubeMusic") {
            buttonsData.push({
                label: "Listen Along",
                url: currentMessage.videoUrl
            });
        }
        else if (currentMessage.timeLeft == LIVESTREAM_TIME_ID) {
            buttonsData.push({
                label: "Watch Livestream",
                url: currentMessage.videoUrl
            });
        }
        else {
            buttonsData.push({
                label: "Ver Video",
                url: currentMessage.videoUrl
            });
        }
    }

    let presenceData = {
        details: currentMessage.title.substring(0, 128),
        state: stateData.substring(0, 128),
        assets: assetsData,
        timestamps: timeStampsData,
    };
    if (buttonsData.length > 0) {
        presenceData.buttons = buttonsData;
    }

    return presenceData;
}

function updateCallback() {
    let presenceData = generatePresenceData();
    if (LOGGING) console.log("Presence data:", presenceData);
    sendToAPI(presenceData);
}

let pipeInterval = setInterval(function () {
    let inclusionExclusionStatus = false;
    if (!(Object.keys(currentMessage).length == 0) && (isExcluded(currentMessage.title, currentMessage.author, currentMessage.videoUrl) || !isIncluded(currentMessage.title, currentMessage.author, currentMessage.videoId))) {
        inclusionExclusionStatus = true;
    }
    let delaySinceUpdate = new Date().getTime() - lastUpdated;
    if (!settings.enabled || !(currentMessage.scriptId in settings.tabEnabledList) || delaySinceUpdate >= 3 * NORMAL_MESSAGE_DELAY || inclusionExclusionStatus) {
        if (!isIdle) {
            idleCallback();
        }
        return;
    }
    if (delaySinceUpdate >= 2 * NORMAL_MESSAGE_DELAY) {
        currentMessage.scriptId = null;
    }

    let skipMessage = false;
    if (previousMessage.timeLeft >= currentMessage.timeLeft && ((1000 * (previousMessage.timeLeft - currentMessage.timeLeft) < 2 * NORMAL_MESSAGE_DELAY) || (previousMessage.timeLeft == LIVESTREAM_TIME_ID && currentMessage.timeLeft != LIVESTREAM_TIME_ID))) {
        skipMessage = true;
    }
    if (!(previousMessage.title == currentMessage.title && previousMessage.author == currentMessage.author && previousMessage.thumbnailUrl == currentMessage.thumbnailUrl && skipMessage)) {
        updateCallback();
    }

    previousMessage.title = currentMessage.title;
    previousMessage.author = currentMessage.author;
    previousMessage.timeLeft = currentMessage.timeLeft;
    previousMessage.thumbnailUrl = currentMessage.thumbnailUrl;
    isIdle = false;
}, NORMAL_MESSAGE_DELAY);

// EXTENSION UPDATE HANDLER

chrome.runtime.onUpdateAvailable.addListener(function (details) {
    console.log(`YTDP IS updating to ${details.version}`);
    chrome.runtime.reload();
});

