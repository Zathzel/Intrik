<?php

namespace App\Events;

use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class CardRevealed implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public $roomId;
    public $payload; // { revealer: 'Naufal', card: 'Duke', isLying: false }

    public function __construct($roomId, $payload) {
        $this->roomId = $roomId;
        $this->payload = $payload;
    }

    public function broadcastOn(): array {
        return [new Channel('game.' . $this->roomId)];
    }

    public function broadcastAs() {
        return 'card.revealed';
    }
}