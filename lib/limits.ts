// Limits shared by the server and the browser.

/** Messages one device may send in a day. The browser checks it before sending; the server checks it again. */
export const DAILY_MESSAGE_CAP = 25;

export const DAILY_CAP_MESSAGE = `You have reached today's limit of ${DAILY_MESSAGE_CAP} messages. Please come back tomorrow. If you still need help, use the Query Form button at the top.`;
