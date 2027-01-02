<x-layout>
    <x-slot:header>Dashboard</x-slot:header>
    <mighty:widgets.card title="Outer">
        <mighty:slot name="header"><b>{{ $title }}</b></mighty:slot>
        <mighty:widgets.card title="Inner">
            <mighty:slot name="header"><em>Nested</em></mighty:slot>
            <p>{{ $description }}</p>
        </mighty:widgets.card>
    </mighty:widgets.card>
    <mighty:widgets.card title="Suppressed">
        <mighty:slot name="header"></mighty:slot>
    </mighty:widgets.card>
    @if (false)
        <mighty:missing />
    @endif
    {{ $card }}
    {{ $card }}
</x-layout>
