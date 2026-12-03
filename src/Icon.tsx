import type { CSSProperties } from 'react';
import menu from './assets/coolicons/menu.svg';
import search from './assets/coolicons/search.svg';
import close from './assets/coolicons/close.svg';
import arrowUpRight from './assets/coolicons/arrow-up-right.svg';
import arrowRight from './assets/coolicons/arrow-right.svg';
import arrowLeft from './assets/coolicons/arrow-left.svg';
import arrowUp from './assets/coolicons/arrow-up.svg';
import arrowDown from './assets/coolicons/arrow-down.svg';
import sliderTwo from './assets/coolicons/slider-2.svg';
import chevronDown from './assets/coolicons/chevron-down.svg';
import chevronLeft from './assets/coolicons/chevron-left.svg';
import chevronRight from './assets/coolicons/chevron-right.svg';
import mapPin from './assets/coolicons/map-pin.svg';
import instagram from './assets/coolicons/instagram.svg';
import facebook from './assets/coolicons/facebook.svg';
import whatsapp from './assets/coolicons/whatsapp.svg';
import shuffle from './assets/coolicons/shuffle.svg';
import searchClose from './assets/coolicons/search-close.svg';
import check from './assets/coolicons/check.svg';
import circleCheck from './assets/coolicons/circle-check.svg';
import circleInfo from './assets/coolicons/circle-info.svg';
import share from './assets/coolicons/share.svg';
import copy from './assets/coolicons/copy.svg';
import upload from './assets/coolicons/upload.svg';
import plus from './assets/coolicons/plus.svg';
import radio from './assets/coolicons/radio.svg';
import radioChecked from './assets/coolicons/radio-checked.svg';
import users from './assets/coolicons/users.svg';
import megaphone from './assets/coolicons/megaphone.svg';
import chatCircle from './assets/coolicons/chat-circle.svg';

// Coolicons Line / Regular, @coolicons/svg 5.5.0 (MIT).
const icons = {
  menu,
  search,
  close,
  'arrow-up-right': arrowUpRight,
  'arrow-right': arrowRight,
  'arrow-left': arrowLeft,
  'arrow-up': arrowUp,
  'arrow-down': arrowDown,
  'slider-2': sliderTwo,
  'chevron-down': chevronDown,
  'chevron-left': chevronLeft,
  'chevron-right': chevronRight,
  'map-pin': mapPin,
  instagram,
  facebook,
  whatsapp,
  shuffle,
  'search-close': searchClose,
  check,
  'circle-check': circleCheck,
  'circle-info': circleInfo,
  share,
  copy,
  upload,
  plus,
  radio,
  'radio-checked': radioChecked,
  users,
  megaphone,
  'chat-circle': chatCircle,
};

export function Icon({ type, size }: { type: keyof typeof icons; size?: number }) {
  return <span className="icon" aria-hidden="true"
    style={{ '--icon-image': `url("${icons[type]}")`, '--icon-size': size && `${size}px` } as CSSProperties} />;
}
