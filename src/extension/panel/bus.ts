// Messages between the panel and the background page.

import { openChannel, type ChannelMessage } from "../common";

let handler: (msg: ChannelMessage) => void = () => undefined;
export const onMessage = (fn: (msg: ChannelMessage) => void) => (handler = fn);
export const channel = openChannel((msg) => handler(msg));
