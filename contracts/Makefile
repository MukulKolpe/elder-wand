.PHONY: build test fmt fmt-check snapshot clean deploy-base-sepolia deploy-op-sepolia

build:
	forge build

test:
	forge test -vvv

fmt:
	forge fmt

fmt-check:
	forge fmt --check

snapshot:
	forge snapshot

clean:
	forge clean

# Needs DEPLOYER_PRIVATE_KEY and the RPC URLs in .env. Safe to run again.
deploy-base-sepolia:
	forge script script/Deploy.s.sol --rpc-url base_sepolia --broadcast --slow

deploy-op-sepolia:
	forge script script/Deploy.s.sol --rpc-url op_sepolia --broadcast --slow
