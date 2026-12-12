declare namespace chrome {
  namespace runtime {
    function getURL(path: string): string;
  }
  namespace sidePanel {
    function setPanelBehavior(options: { openPanelOnActionClick?: boolean }): Promise<void>;
  }
  namespace tabs {
    interface Tab {
      id?: number;
      url?: string;
      active?: boolean;
    }
    function query(queryInfo: { active?: boolean; currentWindow?: boolean }): Promise<Tab[]>;
    const onActivated: {
      addListener(callback: (activeInfo: { tabId: number }) => void): void;
      removeListener(callback: (activeInfo: { tabId: number }) => void): void;
    };
    const onUpdated: {
      addListener(callback: (tabId: number, changeInfo: { status?: string }) => void): void;
      removeListener(callback: (tabId: number, changeInfo: { status?: string }) => void): void;
    };
  }
  namespace scripting {
    interface InjectionResult<T = unknown> {
      result?: T;
    }
    function executeScript<T = unknown, Args extends unknown[] = unknown[]>(injection: {
      target: { tabId: number };
      world?: 'MAIN' | 'ISOLATED';
      files?: string[];
      func?: (...args: Args) => T;
      args?: Args;
    }): Promise<Array<InjectionResult<T>>>;
  }
  namespace devtools {
    namespace inspectedWindow {
      const tabId: number;
      function eval<T = unknown>(
        expression: string,
        callback?: (result: T, exceptionInfo?: { isError?: boolean; isException?: boolean; description?: string; value?: string }) => void,
      ): void;
    }
    namespace panels {
      interface ExtensionPanel {
        onShown: { addListener(callback: (window: Window) => void): void };
        onHidden: { addListener(callback: () => void): void };
      }
      interface ExtensionSidebarPane {
        setPage(path: string): void;
      }
      function create(
        title: string,
        iconPath: string,
        pagePath: string,
        callback?: (panel: ExtensionPanel) => void,
      ): void;
      const elements: {
        onSelectionChanged: {
          addListener(callback: () => void): void;
          removeListener(callback: () => void): void;
        };
        createSidebarPane(
          title: string,
          callback?: (pane: ExtensionSidebarPane) => void,
        ): void;
      };
    }
  }
}
