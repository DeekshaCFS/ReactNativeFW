// src/hooks/useSuggestionDismiss.ts
//
// Auto-complete lists (state, city, customer name / number) opened as you type, but nothing
// closed them: pressing Back (Android hides the keyboard without blurring the field) or
// tapping elsewhere left the list sitting over the form.
//
//   useCloseOnKeyboardHide(close)  -> runs `close` whenever the keyboard goes away.
//   closeSoon(close)               -> for a field's onBlur: waits a moment so a tap on a
//                                     suggestion still registers before the list disappears.
import {useEffect, useRef} from 'react';
import {Keyboard} from 'react-native';

export function useCloseOnKeyboardHide(close: () => void) {
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidHide', () => closeRef.current());
    return () => sub.remove();
  }, []);
}

export const closeSoon = (close: () => void, delayMs: number = 200) => {
  setTimeout(close, delayMs);
};
