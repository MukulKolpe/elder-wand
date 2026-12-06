.PHONY: build test fmt fmt-check snapshot clean deploy-base-sepolia deploy-op-sepolia \
	name-commit name-register wallet-base-sepolia wallet-op-sepolia \
	apprentice-wallet-base-sepolia apprentice-wallet-op-sepolia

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

# Registers the agent's name on Sepolia. Needs DEPLOYER_PRIVATE_KEY and AGENT_PRIVATE_KEY.
# Writing a new storage slot on Sepolia costs far more gas than forge's simulation counts, so
# its gas limits come out too low; gas there costs almost nothing, so ten times is cheap.
# Tenderly's gateway serves the older blocks forge asks for; some public nodes do not.
NAME_SETUP = forge script script/SetupName.s.sol --rpc-url https://sepolia.gateway.tenderly.co \
	--broadcast --slow --gas-estimate-multiplier 1000

name-commit:
	$(NAME_SETUP) --sig "commit()"

# At least a minute after name-commit.
name-register:
	$(NAME_SETUP) --sig "register()"

# Creates the agent's wallet, at the same address on both chains.
wallet-base-sepolia:
	forge script script/CreateWallet.s.sol --rpc-url base_sepolia --broadcast --slow

wallet-op-sepolia:
	forge script script/CreateWallet.s.sol --rpc-url op_sepolia --broadcast --slow

# Creates the wallet of apprentice.elderwand.eth. Whoever holds the name's wand role during its
# term is the master, so every apprentice inherits the same wallet.
APPRENTICE_WALLET = forge script script/CreateWallet.s.sol --sig "create(string)" apprentice \
	--broadcast --slow

apprentice-wallet-base-sepolia:
	$(APPRENTICE_WALLET) --rpc-url base_sepolia

apprentice-wallet-op-sepolia:
	$(APPRENTICE_WALLET) --rpc-url op_sepolia
