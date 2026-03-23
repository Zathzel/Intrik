<?php

namespace App\Events;

use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow; // PENTING: Pakai Now
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class CardLost implements ShouldBroadcastNow
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public $roomId;
    public $payload; // Kita bungkus data dalam 'payload' agar sesuai dengan Frontend

    /**
     * Create a new event instance.
     */
    public function __construct($roomId, $player, $cardName, $reason)
    {
        $this->roomId = $roomId;
        
        // Bungkus data agar di React bisa diakses via e.payload
        $this->payload = [
            'player'   => $player,
            'cardName' => $cardName,
            'reason'   => $reason
        ];
    }

    /**
     * Get the channels the event should broadcast on.
     */
    public function broadcastOn(): array
    {
        // Pastikan Channel-nya PUBLIC dan sesuai format 'game.ROOMID'
        return [
            new Channel('game.' . $this->roomId),
        ];
    }

    /**
     * Nama event custom agar di React bisa dilisten sebagai '.card.lost'
     */
    public function broadcastAs()
    {
        return 'card.lost';
    }
}