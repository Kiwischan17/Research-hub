import appsIcon from "@material-design-icons/svg/outlined/apps.svg?raw";
import timerIcon from "@material-design-icons/svg/outlined/timer.svg?raw";
import accountTreeIcon from "@material-design-icons/svg/outlined/account_tree.svg?raw";
import homeIcon from "@material-design-icons/svg/outlined/home.svg?raw";
import menuBookIcon from "@material-design-icons/svg/outlined/menu_book.svg?raw";
import codeIcon from "@material-design-icons/svg/outlined/code.svg?raw";
import taskAltIcon from "@material-design-icons/svg/outlined/task_alt.svg?raw";
import eventIcon from "@material-design-icons/svg/outlined/event.svg?raw";
import notificationsIcon from "@material-design-icons/svg/outlined/notifications.svg?raw";
import searchIcon from "@material-design-icons/svg/outlined/search.svg?raw";
import addIcon from "@material-design-icons/svg/outlined/add.svg?raw";
import closeIcon from "@material-design-icons/svg/outlined/close.svg?raw";
import contentCopyIcon from "@material-design-icons/svg/outlined/content_copy.svg?raw";
import checkIcon from "@material-design-icons/svg/outlined/check.svg?raw";
import openInNewIcon from "@material-design-icons/svg/outlined/open_in_new.svg?raw";
import folderIcon from "@material-design-icons/svg/outlined/folder.svg?raw";
import filterListIcon from "@material-design-icons/svg/outlined/filter_list.svg?raw";
import settingsIcon from "@material-design-icons/svg/outlined/settings.svg?raw";
import expandMoreIcon from "@material-design-icons/svg/outlined/expand_more.svg?raw";
import moreHorizIcon from "@material-design-icons/svg/outlined/more_horiz.svg?raw";
import infoIcon from "@material-design-icons/svg/outlined/info.svg?raw";
import archiveIcon from "@material-design-icons/svg/outlined/archive.svg?raw";
import pinIcon from "@material-design-icons/svg/outlined/push_pin.svg?raw";
import pinFilledIcon from "@material-design-icons/svg/filled/push_pin.svg?raw";
import volumeUpIcon from "@material-design-icons/svg/outlined/volume_up.svg?raw";
import volumeOffIcon from "@material-design-icons/svg/outlined/volume_off.svg?raw";

import arrowRightIcon from "@material-design-icons/svg/outlined/arrow_forward.svg?raw";
import arrowUpRightIcon from "@material-design-icons/svg/outlined/north_east.svg?raw";

const ICON_REGISTRY = {
  arrow: arrowRightIcon,
  diagonal: arrowUpRightIcon,
  home: homeIcon,
  apps: appsIcon,
  timer: timerIcon,
  accountTree: accountTreeIcon,
  library: menuBookIcon,
  workspace: codeIcon,
  tasks: taskAltIcon,
  calendar: eventIcon,
  notifications: notificationsIcon,
  search: searchIcon,
  add: addIcon,
  close: closeIcon,
  copy: contentCopyIcon,
  check: checkIcon,
  external: openInNewIcon,
  folder: folderIcon,
  filter: filterListIcon,
  settings: settingsIcon,
  chevronDown: expandMoreIcon,
  more_horiz: moreHorizIcon,
  info: infoIcon,
  archive: archiveIcon,
  pin: pinIcon,
  pinFilled: pinFilledIcon,
  volumeUp: volumeUpIcon,
  volumeOff: volumeOffIcon,
} as const;

export type MaterialIconName = keyof typeof ICON_REGISTRY;

interface MaterialIconProps {
  name: MaterialIconName;
  size?: number;
  label?: string;
}

export function MaterialIcon({ name, size = 20, label }: MaterialIconProps) {
  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={{ width: size, height: size, display: "inline-flex", alignItems: "center", justifyContent: "center" }}
      dangerouslySetInnerHTML={{
        __html: ICON_REGISTRY[name].replace("<svg ", `<svg width="${size}" height="${size}" fill="currentColor" `),
      }}
    />
  );
}

