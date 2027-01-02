import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useContext } from "react";
import { AuthContext } from "@/components/auth/Auth";
import { useChainRatingWriter } from "@/components/chain-identity/useChainRatingWriter";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import UserPageRepNewRepSearch from "@/components/user/rep/new-rep/UserPageRepNewRepSearch";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { useRepAllocation } from "@/hooks/useRepAllocation";
import { commonApiFetch } from "@/services/api/common-api";

jest.unmock("react-use");
jest.mock("@/components/chain-identity/useChainRatingWriter", () => ({
  ...jest.requireActual("@/components/chain-identity/useChainRatingWriter"),
  useChainRatingWriter: jest.fn(),
}));
jest.mock("@/hooks/useRepAllocation", () => ({ useRepAllocation: jest.fn() }));
jest.mock("@/services/api/common-api", () => ({
  ...jest.requireActual("@/services/api/common-api"),
  commonApiFetch: jest.fn(),
}));

/** A promise settled by hand, standing in for a profile reload. */
function deferred() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Grants 25 REP for "Art" on the 6529 Network, with the given refresh. */
async function grant(refresh: Promise<void>) {
  const user = userEvent.setup();
  const write = jest.fn().mockResolvedValue(undefined);
  const setToast = jest.fn();
  const onClose = jest.fn();
  const onProfileRepModify = jest.fn(() => refresh);
  jest.mocked(useChainRatingWriter).mockReturnValue(write);
  jest
    .mocked(commonApiFetch)
    .mockImplementation(async ({ endpoint }) =>
      endpoint.startsWith("rep/categories/availability?") ? true : ["Art"]
    );
  jest.mocked(useRepAllocation).mockReturnValue({
    repState: {
      category: "Art",
      rating: 0,
      contributor_count: 0,
      rater_contribution: 0,
    },
    ratingStats: [],
    heroAvailableRep: 100,
    proxyAvailableCredit: null,
    minMaxValues: { min: -100, max: 100 },
    isError: false,
    isFetching: false,
    retry: jest.fn(),
  } as unknown as ReturnType<typeof useRepAllocation>);
  function Harness() {
    const auth = useContext(AuthContext);
    const queries = useContext(ReactQueryWrapperContext);
    return (
      <AuthContext.Provider value={{ ...auth, setToast }}>
        <ReactQueryWrapperContext.Provider
          value={{ ...queries, onProfileRepModify }}
        >
          <UserPageRepNewRepSearch
            overview={null}
            profile={{ query: "recipient" } as ApiIdentity}
            onSuccess={onClose}
            onCancel={onClose}
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );
  }
  const { unmount } = render(<Harness />);
  await user.type(
    screen.getByRole("combobox", { name: "Category to grant REP for" }),
    "Art{Enter}"
  );
  await screen.findByRole("button", { name: "Change category" });
  const amount = screen.getByRole("textbox", {
    name: "Your total REP for this category",
  });
  await user.clear(amount);
  await user.type(amount, "25");
  await user.click(screen.getByRole("button", { name: "Grant Rep" }));
  // The rating is in a block and the person has been told so.
  await waitFor(() =>
    expect(setToast).toHaveBeenCalledWith(
      expect.objectContaining({ type: "success" })
    )
  );
  await waitFor(() => expect(onProfileRepModify).toHaveBeenCalledTimes(1));
  expect(write).toHaveBeenCalledTimes(1);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 500));
  });
  return { onClose, setToast, write, user, unmount };
}

/**
 * Reopens the Grant Rep form after the first one closed, with its own
 * close callback and reload, and drafts 10 REP for "Art" without granting.
 */
async function reopen(user: ReturnType<typeof userEvent.setup>) {
  const onClose = jest.fn();
  const onProfileRepModify = jest.fn(() => Promise.resolve());
  function Reopened() {
    const auth = useContext(AuthContext);
    const queries = useContext(ReactQueryWrapperContext);
    return (
      <AuthContext.Provider value={{ ...auth }}>
        <ReactQueryWrapperContext.Provider
          value={{ ...queries, onProfileRepModify }}
        >
          <UserPageRepNewRepSearch
            overview={null}
            profile={{ query: "recipient" } as ApiIdentity}
            onSuccess={onClose}
            onCancel={onClose}
          />
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    );
  }
  render(<Reopened />);
  await user.type(
    screen.getByRole("combobox", { name: "Category to grant REP for" }),
    "Art{Enter}"
  );
  await screen.findByRole("button", { name: "Change category" });
  const amount = screen.getByRole("textbox", {
    name: "Your total REP for this category",
  });
  await user.clear(amount);
  await user.type(amount, "10");
  return { onClose, onProfileRepModify, amount };
}

/** The old form's reload settles while a new draft is open. */
async function settleBehindNewForm(settle: (d: ReturnType<typeof deferred>) => void) {
  const d = deferred();
  const { onClose, setToast, write, user, unmount } = await grant(d.promise);
  expect(onClose).toHaveBeenCalledTimes(1);
  unmount();
  const second = await reopen(user);
  await act(async () => {
    settle(d);
    await new Promise((resolve) => setTimeout(resolve, 500));
  });
  // No second submission, and no late notice for the saved grant.
  expect(write).toHaveBeenCalledTimes(1);
  expect(setToast).toHaveBeenCalledTimes(1);
  expect(setToast).toHaveBeenCalledWith(
    expect.objectContaining({ type: "success" })
  );
  // The new draft is untouched and still open.
  expect(second.onClose).not.toHaveBeenCalled();
  expect(second.onProfileRepModify).not.toHaveBeenCalled();
  expect(second.amount).toHaveValue("10");
  expect(
    screen.getByRole("button", { name: "Grant Rep" })
  ).toBeInTheDocument();
}

describe("Grant REP on the 6529 Network", () => {
  it("control: closes when the refresh completes", async () => {
    const { onClose } = await grant(Promise.resolve());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes when the refresh fails", async () => {
    const { onClose } = await grant(Promise.reject(new Error("offline")));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes while the refresh is still waiting", async () => {
    const { onClose } = await grant(new Promise<void>(() => {}));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("a reopened form is left alone when the old reload completes", async () => {
    await settleBehindNewForm((d) => d.resolve());
  });

  it("a reopened form is left alone when the old reload fails", async () => {
    await settleBehindNewForm((d) => d.reject(new Error("offline")));
  });
});
