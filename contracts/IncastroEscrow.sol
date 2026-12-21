// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

/// Native-ETH milestones. No owner, fees, upgrades, or automated quality verdicts.
contract IncastroEscrow {
    struct Work { address customer; address payee; bytes32 brief; uint64 due; uint32 cursor; uint32 count; uint256 remaining; bool closed; bool customerCancel; bool payeeCancel; }
    struct Milestone { uint256 amount; bytes32 delivery; uint8 status; } // 0 open, 1 submitted, 2 accepted
    mapping(bytes32 => Work) public works;
    mapping(bytes32 => mapping(uint256 => Milestone)) public milestones;
    mapping(address => uint256) public claimable;
    uint256 private entered;
    event Funded(bytes32 indexed id, address indexed customer, address indexed payee, bytes32 brief, uint64 due, uint256 total);
    event Submitted(bytes32 indexed id, uint256 indexed index, bytes32 delivery);
    event Rejected(bytes32 indexed id, uint256 indexed index);
    event Accepted(bytes32 indexed id, uint256 indexed index, uint256 amount);
    event CancellationRequested(bytes32 indexed id, address indexed party);
    event Refunded(bytes32 indexed id, address indexed customer, uint256 amount);
    event Withdrawn(address indexed payee, address indexed recipient, uint256 amount);
    modifier nonReentrant() { require(entered == 0, "Reentry"); entered = 1; _; entered = 0; }

    function fund(bytes32 id, address payee, bytes32 brief, uint64 due, uint256[] calldata amounts) external payable {
        require(id != bytes32(0) && brief != bytes32(0), "Missing reference");
        require(works[id].customer == address(0), "Already funded");
        require(payee != address(0) && payee != msg.sender, "Invalid payee");
        require(due > block.timestamp && amounts.length > 0 && amounts.length <= 24, "Invalid schedule");
        uint256 total;
        for (uint256 i; i < amounts.length; ++i) { require(amounts[i] > 0, "Zero amount"); total += amounts[i]; milestones[id][i].amount = amounts[i]; }
        require(msg.value == total, "Exact budget required");
        works[id] = Work(msg.sender, payee, brief, due, 0, uint32(amounts.length), total, false, false, false);
        emit Funded(id, msg.sender, payee, brief, due, total);
    }
    function submit(bytes32 id, bytes32 delivery) external {
        Work storage w = works[id];
        require(msg.sender == w.payee && !w.closed && block.timestamp <= w.due, "Not deliverable");
        require(delivery != bytes32(0), "Empty delivery");
        Milestone storage m = milestones[id][w.cursor];
        require(m.status == 0, "Already submitted");
        m.delivery = delivery; m.status = 1;
        // A new delivery invalidates an earlier cancellation request.
        w.customerCancel = false; w.payeeCancel = false;
        emit Submitted(id, w.cursor, delivery);
    }
    function reject(bytes32 id) external {
        Work storage w = works[id];
        require(msg.sender == w.customer && !w.closed, "Not customer");
        Milestone storage m = milestones[id][w.cursor];
        require(m.status == 1, "No delivery");
        m.status = 0; m.delivery = bytes32(0);
        emit Rejected(id, w.cursor);
    }
    function accept(bytes32 id) external {
        Work storage w = works[id];
        require(msg.sender == w.customer && !w.closed, "Not customer");
        Milestone storage m = milestones[id][w.cursor];
        require(m.status == 1, "No delivery");
        uint256 index = w.cursor;
        m.status = 2; w.remaining -= m.amount; claimable[w.payee] += m.amount;
        ++w.cursor;
        w.customerCancel = false; w.payeeCancel = false;
        if (w.cursor == w.count) w.closed = true;
        emit Accepted(id, index, m.amount);
    }
    function requestCancel(bytes32 id) external {
        Work storage w = works[id];
        require(!w.closed && w.customer != address(0), "Closed");
        require(msg.sender == w.customer || msg.sender == w.payee, "Not party");
        if (msg.sender == w.customer) w.customerCancel = true; else w.payeeCancel = true;
        emit CancellationRequested(id, msg.sender);
        if (w.customerCancel && w.payeeCancel) _refund(id, w);
    }
    function refundExpired(bytes32 id) external {
        Work storage w = works[id];
        require(msg.sender == w.customer && !w.closed && block.timestamp > w.due, "Not refundable");
        require(milestones[id][w.cursor].status == 0, "Delivery needs resolution");
        _refund(id, w);
    }
    function _refund(bytes32 id, Work storage w) private {
        uint256 amount = w.remaining; w.remaining = 0; w.closed = true;
        claimable[w.customer] += amount;
        emit Refunded(id, w.customer, amount);
    }
    function withdraw(address payable recipient) external nonReentrant {
        require(recipient != address(0), "Invalid recipient");
        uint256 amount = claimable[msg.sender]; require(amount > 0, "No balance");
        claimable[msg.sender] = 0;
        (bool ok,) = recipient.call{value: amount}(""); require(ok, "Transfer failed");
        emit Withdrawn(msg.sender, recipient, amount);
    }
}
