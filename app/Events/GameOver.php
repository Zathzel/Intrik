<?php

namespace App\Events;

use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class GameOver implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public $roomId;
    public $winnerName;

    public function __construct($roomId, $winnerName) {
        $this->roomId = $roomId;
        $this->winnerName = $winnerName;
    }

    public function broadcastOn(): array {
        return [new Channel('game.' . $this->roomId)];
    }

    public function broadcastAs() {
        return 'game.over';
    }
}