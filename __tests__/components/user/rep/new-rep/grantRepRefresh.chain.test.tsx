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
  render(<Harness />);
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
  return { onClose };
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
});
