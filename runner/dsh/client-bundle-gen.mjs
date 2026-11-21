// 生成 DSH 0.2.2-rc.5 浏览器端预编译 CJS 模块（免 tsdown/JSX 编译，原生挂载 conversation.view + Quote + input.dock，<= 220 行）
export function renderDshClientBundleJs() {
  return `window.__ModuleLoader__.load({ id: "dsh-donegate", factory: (require) => {
  var module = { exports: {} }; var exports = module.exports;
  var React = require("react");
  var h = React.createElement;

  var NS = "dshDonegate";
  var zh = {
    "view.donegate": "完结门",
    "dock.empty": "",
    "dock.fly": "🎯 飞去节点",
    "dock.dismiss": "收起"
  };
  var en = {
    "view.donegate": "DoneGate",
    "dock.empty": "",
    "dock.fly": "Locate node",
    "dock.dismiss": "Dismiss"
  };

  function DoneGateIcon(props) {
    var sz = (props && props.size) || 16;
    return h("svg", { width: sz, height: sz, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true },
      h("rect", { x: 3, y: 4, width: 18, height: 16, rx: 3 }),
      h("path", { d: "M8 12l2.5 2.5L16 9" })
    );
  }

  function createDockStore() {
    var state = { items: [], expanded: false };
    var subs = new Set();
    return {
      getSnapshot: function () { return state; },
      subscribe: function (fn) { subs.add(fn); return function () { subs.delete(fn); }; },
      setItems: function (items) {
        state = { items: Array.isArray(items) ? items : [], expanded: state.expanded };
        subs.forEach(function (fn) { try { fn(); } catch (_e) {} });
      },
      setExpanded: function (expanded) {
        if (state.expanded === expanded) return;
        state = { items: state.items, expanded: Boolean(expanded) };
        subs.forEach(function (fn) { try { fn(); } catch (_e) {} });
      }
    };
  }

  var dockStore = createDockStore();
  var iframeBySession = new Map();

  function DoneGateCanvasView(props) {
    var sessionId = props.sessionId || "default";
    var inputActions = props.inputActions;
    var openRightResource = props.openRightResource;
    var frameRef = React.useRef(null);

    React.useEffect(function () {
      if (frameRef.current) iframeBySession.set(sessionId, frameRef.current);
      function onMessage(ev) {
        var data = ev && ev.data;
        if (!data || typeof data !== "object" || data.source !== "donegate-canvas") return;
        if (data.sessionId && data.sessionId !== sessionId) return;
        if (data.type === "dg:insert-quote" && inputActions && typeof inputActions.insertQuote === "function") {
          var ok = inputActions.insertQuote(String(data.text || ""), data.summary);
          if (ok && typeof inputActions.focus === "function") inputActions.focus();
        } else if (data.type === "dg:open-right-file" && typeof openRightResource === "function" && data.address) {
          openRightResource(String(data.address));
        } else if (data.type === "dg:dock-sync" && Array.isArray(data.items)) {
          dockStore.setItems(data.items);
        }
      }
      window.addEventListener("message", onMessage);
      return function () {
        window.removeEventListener("message", onMessage);
        if (iframeBySession.get(sessionId) === frameRef.current) iframeBySession.delete(sessionId);
      };
    }, [sessionId, inputActions, openRightResource]);

    var src = "/donegate/api/canvas?dsh=1&sessionId=" + encodeURIComponent(sessionId);
    return h("div", {
      style: { width: "100%", height: "calc(var(--dsh-conversation-viewport-height, 78vh) - var(--dsh-composer-height, 118px) - 8px)", minHeight: "420px", position: "relative", overflow: "hidden", borderRadius: "10px" }
    }, h("iframe", {
      ref: frameRef,
      src: src,
      title: "DoneGate V4 Workbench",
      style: { width: "100%", height: "100%", border: "0", display: "block", background: "transparent" }
    }));
  }

  function DoneGateInputDock(props) {
    var sessionId = props.sessionId || "default";
    var snap = props.useDockState ? props.useDockState(function (s) { return s; }) : dockStore.getSnapshot();
    var items = (snap && snap.items) || [];
    if (!items.length) return null;
    var top = items[0];
    var isQuestion = top.kind === "question" || top.kind === "blocked";
    var expanded = Boolean(snap.expanded || isQuestion);

    function flyToNode(nodeId) {
      var ifr = iframeBySession.get(sessionId);
      if (ifr && ifr.contentWindow) {
        ifr.contentWindow.postMessage({ source: "donegate-host", type: "dg:focus-node", nodeId: nodeId }, "*");
      }
    }

    function dismissTop() {
      dockStore.setItems(items.slice(1));
    }

    var borderCol = top.tone === "bad" ? "rgba(239,68,68,0.45)" : (top.tone === "warn" ? "rgba(245,158,11,0.45)" : "rgba(59,130,246,0.38)");
    return h("div", {
      onMouseEnter: function () { dockStore.setExpanded(true); },
      onMouseLeave: function () { if (!isQuestion) dockStore.setExpanded(false); },
      style: {
        width: "100%", boxSizing: "border-box", marginBottom: "6px", padding: expanded ? "8px 12px" : "4px 12px",
        borderRadius: "10px", border: "1px solid " + borderCol,
        background: "rgba(22, 24, 29, 0.92)", color: "#e5e7eb", fontSize: "12.5px",
        transition: "all 140ms ease", display: "flex", flexDirection: "column", gap: "6px"
      }
    },
      h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" } },
        h("div", { style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: expanded ? "normal" : "nowrap", flex: 1 } },
          h("strong", { style: { marginRight: "6px", color: "#93c5fd" } }, isQuestion ? "❓ 待你拍板" : "⚡ 完结门回执"),
          String(top.title || "")
        ),
        h("div", { style: { display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 } },
          top.targetNodeId ? h("button", {
            type: "button",
            onClick: function () { flyToNode(top.targetNodeId); },
            style: { padding: "2px 8px", borderRadius: "6px", border: "1px solid rgba(147,197,253,0.4)", background: "transparent", color: "#93c5fd", cursor: "pointer", fontSize: "11.5px" }
          }, "🎯 飞去节点") : null,
          h("button", {
            type: "button",
            onClick: dismissTop,
            style: { padding: "2px 6px", borderRadius: "6px", border: "none", background: "transparent", color: "#9ca3af", cursor: "pointer", fontSize: "12px" }
          }, "×")
        )
      ),
      expanded && items.length > 1 ? h("div", { style: { borderTop: "1px solid rgba(255,255,255,0.08)", paddingTop: "4px", display: "flex", flexDirection: "column", gap: "3px", color: "#9ca3af", fontSize: "11.5px" } },
        items.slice(1, 4).map(function (it) {
          return h("div", { key: it.id }, "· " + String(it.title || ""));
        })
      ) : null
    );
  }

  exports.inject = ["slots", "locale"];
  exports.apply = function apply(ctx) {
    ctx.effect(function () { return ctx.locale.register(NS, { zh: zh, en: en }); }, "dsh-donegate: locale");
    var t = ctx.locale.bind(NS);

    ctx.slots.inject("conversation.view", function () {
      return ctx.slots.register({
        name: "conversation.view",
        id: "donegate",
        order: 2,
        locale: NS,
        label: function () { return t("view.donegate"); },
        inject: function () {
          return {
            openRightResource: function (addr) {
              var sr = ctx.get && ctx.get("sidebarRight");
              if (sr && typeof sr.openResource === "function") sr.openResource(addr, { preferNewPane: false });
            }
          };
        }
      }, DoneGateCanvasView);
    });

    ctx.slots.inject("conversation.input.dock", function () {
      return ctx.slots.register({
        name: "conversation.input.dock",
        id: "donegate-dock",
        order: 5,
        locale: NS,
        inject: function () { return { hooks: { dockState: dockStore } }; }
      }, DoneGateInputDock);
    });
  };

  return module.exports;
} });
`;
}
