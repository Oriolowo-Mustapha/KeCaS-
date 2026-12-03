using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace kecas.infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class _011_ScheduledRidesAndUsedResetLinks : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "booking_dispatch_key",
                table: "trips",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "requires_reconciliation",
                table: "payments",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateTable(
                name: "scheduled_rides",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    passenger_id = table.Column<Guid>(type: "uuid", nullable: false),
                    route_code = table.Column<string>(type: "text", nullable: true),
                    vehicle_category = table.Column<int>(type: "integer", nullable: false),
                    party_size = table.Column<int>(type: "integer", nullable: false),
                    pickup_stop_id = table.Column<Guid>(type: "uuid", nullable: true),
                    dropoff_stop_id = table.Column<Guid>(type: "uuid", nullable: true),
                    destination_location = table.Column<string>(type: "text", nullable: true),
                    pickup_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    created_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    expires_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    booking_id = table.Column<Guid>(type: "uuid", nullable: true),
                    expired = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_scheduled_rides", x => x.id);
                    table.ForeignKey(
                        name: "fk_scheduled_rides_bookings_booking_id",
                        column: x => x.booking_id,
                        principalTable: "bookings",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_scheduled_rides_users_passenger_id",
                        column: x => x.passenger_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "used_reset_links",
                columns: table => new
                {
                    fingerprint = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    used_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_used_reset_links", x => x.fingerprint);
                });

            migrationBuilder.CreateIndex(
                name: "ix_scheduled_rides_booking_id",
                table: "scheduled_rides",
                column: "booking_id");

            migrationBuilder.CreateIndex(
                name: "ix_scheduled_rides_expired_booking_id_pickup_utc_created_at_utc",
                table: "scheduled_rides",
                columns: new[] { "expired", "booking_id", "pickup_utc", "created_at_utc" });

            migrationBuilder.CreateIndex(
                name: "ix_scheduled_rides_passenger_id_pickup_utc",
                table: "scheduled_rides",
                columns: new[] { "passenger_id", "pickup_utc" });

            migrationBuilder.CreateIndex(
                name: "ix_used_reset_links_used_at_utc",
                table: "used_reset_links",
                column: "used_at_utc");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "scheduled_rides");

            migrationBuilder.DropTable(
                name: "used_reset_links");

            migrationBuilder.DropColumn(
                name: "booking_dispatch_key",
                table: "trips");

            migrationBuilder.DropColumn(
                name: "requires_reconciliation",
                table: "payments");
        }
    }
}
