// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;
// Synthetic, single-writer test fixture. No payments or off-chain data.
contract Receipt {
 address immutable writer=msg.sender;
 mapping(bytes32=>bool) public used;
 error Duplicate();
 function mark(bytes32 order) public {
  require(msg.sender==writer);
  if(used[order]) revert Duplicate();
  used[order]=true;
 }
 function many(bytes32[] calldata ids) external {
  for(uint i;i<ids.length;++i) mark(ids[i]);
 }
}
