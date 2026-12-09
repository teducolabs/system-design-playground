import { useEffect } from 'react';
import { pageTitle } from '../config/brand';

/** Sets the browser tab title for the current page ("Projects · SysLab") and restores the default on unmount. */
export const useDocumentTitle = (page?: string): void => {
  useEffect(() => {
    document.title = pageTitle(page);
    return () => {
      document.title = pageTitle();
    };
  }, [page]);
};
