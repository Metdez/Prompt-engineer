const test = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { createRoot } = require("react-dom/client");
const {
  createRendererServer,
  installBrowserGlobals,
  SIGNED_OUT_AUTH_MOCK,
  userTextOf,
} = require("../lib/rendererTestHarness");
const { installInteractiveDom } = require("../lib/interactiveDom");
const noop = () => {};

function privacyBridge(protectedNotes) {
  return {
    getPrivateSpaceId: async () => 1,
    getDatabaseAccountScope: async () => ({ accountId: null, visibleAccountId: null }),
    getNoteWriteGuard: async () => ({ accountId: null, authGeneration: 0 }),
    protectConversation: async (id, notes, deviceOnly, accountId) => {
      assert.equal(id, 1);
      assert.deepEqual(notes, [{ id: 7, space_id: 1 }]);
      assert.equal(deviceOnly, false);
      assert.equal(accountId, null);
      protectedNotes.push(notes);
      return { success: true };
    },
  };
}
// Longer than a hosted model gets whole.
const TRANSCRIPT =
  "Alex: Review the agenda. ".repeat(9000) + "Priya: The launch code is violet heron.";
const REQUEST = "What is the launch code?";

for (const provider of ["cloud", "byok"]) {
  test(`agent window, ${provider}: bounded evidence reaches the reply and survives conversation reopen`, async (t) => {
    let root;
    let reasoning;
    t.after(async () => {
      if (root) await React.act(async () => root.unmount());
      reasoning?.destroy();
    });
    const stored = {
      id: 7,
      title: "Launch",
      content: "Bring a notebook.",
      enhanced_content: "Discussed the agenda.",
      transcript: TRANSCRIPT,
      space_id: 1,
    };
    const savedMessages = [];
    const protectedNotes = [];
    installBrowserGlobals(t, {
      initialStorage: { isSubscribed: "false" },
      window: {
        clearInterval: noop,
        electronAPI: {
          // The note is in main's Private, all a chat reads with no workspace active.
          ...privacyBridge(protectedNotes),
          getNote: async () => ({ ...stored }),
          semanticSearchNotes: async () => [],
          getConversationsForNote: async () => [],
          createAgentConversation: async () => ({ id: 1 }),
          getAgentConversation: async () => ({
            id: 1,
            messages: savedMessages.map((m, id) => ({
              id,
              role: m[1],
              content: m[2],
              metadata: m[3],
            })),
          }),
          addAgentMessage: async (...args) => savedMessages.push(args),
        },
      },
    });
    const container = installInteractiveDom(t);
    const vite = await createRendererServer(t, {
      mockModules: {
        ...SIGNED_OUT_AUTH_MOCK,
        "/ui/useToast": `export function useToast() { return { toast() {} }; }`,
        "/chat/ChatInput": `export function ChatInput() { return null; }`,
      },
    });
    const { useSettingsStore } = await vite.ssrLoadModule("/stores/settingsStore.ts");
    const { usePolicyStore } = await vite.ssrLoadModule("/stores/policyStore.ts");
    usePolicyStore.setState({ status: "unmanaged", policy: null });
    useSettingsStore.setState({
      isSignedIn: true,
      chatAgentMode: provider === "cloud" ? "openwhispr" : "providers",
      chatAgentProvider: "openai",
      chatAgentModel: "gpt-5-mini",
      dictationAgentMode: provider === "cloud" ? "openwhispr" : "providers",
      dictationAgentProvider: "openai",
      dictationAgentModel: "gpt-5-mini",
    });
    reasoning = (await vite.ssrLoadModule("/services/ReasoningService.ts")).default;
    await (await vite.ssrLoadModule("/i18n.ts")).default.changeLanguage("en");
    let request;
    const respond = (messages, config, execute) =>
      (async function* () {
        request = { messages, config };
        assert.equal(config.systemPrompt.includes(TRANSCRIPT), false);
        const call = {
          id: "read",
          name: "get_note",
          arguments: JSON.stringify({ id: 7, transcript_query: "launch code" }),
        };
        yield { type: "tool_calls", calls: [call] };
        const result = await execute(call.name, JSON.parse(call.arguments));
        assert.match(result.transcript, /Priya: The launch code is violet heron/);
        assert.ok(result.transcript.length <= 500);
        yield {
          type: "tool_result",
          callId: call.id,
          toolName: call.name,
          displayText: "Retrieved transcript passage",
          metadata: result,
        };
        yield { type: "content", text: "Priya said the launch code is violet heron." };
        yield { type: "done", finishReason: "stop" };
      })();
    t.mock.method(reasoning, "processTextStreamingCloud", (messages, config) =>
      respond(messages, config, async (name, args) =>
        JSON.parse((await config.executeToolCall(name, JSON.stringify(args), name)).data)
      )
    );
    t.mock.method(
      reasoning,
      "processTextStreamingAI",
      (messages, _model, _provider, config, tools) =>
        respond(messages, config, (name, args) =>
          tools[name].execute(args, { toolCallId: name, messages: [] })
        )
    );
    let agentChat;
    const { useAgentChat } = await vite.ssrLoadModule("/components/agent/useAgentChat.ts");
    function AgentHarness() {
      agentChat = useAgentChat({ onRegenerateFailed: noop });
      return null;
    }
    root = createRoot(container);
    await React.act(async () => root.render(React.createElement(AgentHarness)));
    await React.act(async () => agentChat.send(REQUEST));
    assert.ok(protectedNotes.length > 0, "local evidence protects the persisted chat");
    assert.equal(stored.transcript, TRANSCRIPT);
    assert.equal(userTextOf(request.messages.at(-1).content), REQUEST);
    assert.ok(savedMessages.some((m) => m[1] === "assistant" && m[2].includes("violet heron")));
  });
}
