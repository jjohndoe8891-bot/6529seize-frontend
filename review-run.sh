set -u
T=__tests__/components/user/rep/new-rep/grantRepRefresh.chain.test.tsx
F=components/user/rep/new-rep/useGrantRepWrite.ts
node --version
corepack enable pnpm; corepack prepare pnpm@11.29.1 --activate
export SEIZE_SECURE_INSTALL=1
pnpm install --frozen-lockfile --ignore-scripts --silent; echo "STEP install exit=$?"
export NODE_ENV=test
cp "$F" fixed.ts
cp review-before.txt "$F"; grep -c "refreshRatings(chainWrite !== null, refresh)," "$F"
npx jest "$T" --coverage=false > before.log 2>&1; echo "STEP BEFORE exit=$?"
grep -E "^Tests:|closes |Received number" before.log
cp fixed.ts "$F"; rm fixed.ts
npx jest __tests__/components/user/rep __tests__/components/chain-identity --coverage=false --maxWorkers=3 > after.log 2>&1; R=$?
echo "STEP AFTER exit=$R"; grep -E "^(Tests|Test Suites|FAIL)" after.log
exit $R
